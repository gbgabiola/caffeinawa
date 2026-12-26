import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { StoreAlertService } from '../alert/store-alert.service.js';
import { PrismaService } from '../database/prisma.service.js';
import { GcashSettingsService } from '../store/gcash-settings.service.js';
import { gcashSummary } from './gcash-state.js';
import { ADMIN_PAYMENT_INCLUDE, PaymentService } from './payment.service.js';

import type { AdminPayment, GcashPaymentDetails } from '@caffeinawa/types';

/** How long an order waits for the customer to send a reference number. */
export const GCASH_PAYMENT_WINDOW_MS = 30 * 60 * 1000;

const EXPIRY_BATCH = 50;
const CHANGED = 'This payment changed. Refresh and check it again.';

function isDuplicateReference(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class GcashPaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: GcashSettingsService,
    private readonly payments: PaymentService,
    private readonly alerts: StoreAlertService,
  ) {}

  async create(
    tx: Prisma.TransactionClient,
    orderId: string,
    amount: Prisma.Decimal,
  ): Promise<void> {
    await this.settings.assertEnabled(tx);
    await tx.payment.create({
      data: {
        orderId,
        provider: PaymentProvider.GCASH,
        amount,
        currency: 'PHP',
        status: PaymentStatus.PENDING,
        gcashExpiresAt: new Date(Date.now() + GCASH_PAYMENT_WINDOW_MS),
      },
    });
  }

  private async ownPayment(customerId: string, orderId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        orderId,
        provider: PaymentProvider.GCASH,
        order: { customerId },
      },
      include: { order: { select: { status: true } } },
    });
    if (!payment) throw new NotFoundException('GCash payment not found');
    return payment;
  }

  async details(
    customerId: string,
    orderId: string,
  ): Promise<GcashPaymentDetails> {
    const payment = await this.ownPayment(customerId, orderId);
    const summary = gcashSummary(payment, payment.order.status);
    const payable =
      summary.state === 'awaiting_payment' || summary.state === 'not_found';
    return {
      ...summary,
      amount: payment.amount.toNumber(),
      ...(payable && {
        account: await this.settings.account(),
        ...(payment.gcashExpiresAt && {
          expiresAt: payment.gcashExpiresAt.toISOString(),
        }),
      }),
    };
  }

  async submitReference(
    customerId: string,
    orderId: string,
    reference: string,
  ): Promise<GcashPaymentDetails> {
    const payment = await this.ownPayment(customerId, orderId);
    // Sending the same number again, such as after a lost response, is harmless.
    if (payment.gcashReference === reference)
      return this.details(customerId, orderId);

    const now = new Date();
    try {
      // A submitted number stays fixed until the store has checked it. Otherwise
      // a matched transfer could be swapped out and used for another order.
      const submitted = await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: PaymentStatus.PENDING,
          gcashReference: null,
          order: { status: OrderStatus.PENDING },
          OR: [{ gcashExpiresAt: null }, { gcashExpiresAt: { gt: now } }],
        },
        data: {
          gcashReference: reference,
          gcashSubmittedAt: now,
          gcashRejectedAt: null,
          gcashExpiresAt: null,
        },
      });
      if (submitted.count !== 1)
        throw new ConflictException(
          'This order can no longer take a reference number. Refresh to see its status, and contact the store if you already paid.',
        );
    } catch (error: unknown) {
      if (isDuplicateReference(error))
        throw new ConflictException(
          'That reference number was already sent for another order. Check your GCash receipt and try again.',
        );
      throw error;
    }
    this.alerts.gcashReferenceSent(
      orderId,
      payment.amount.toNumber(),
      reference,
    );
    return this.details(customerId, orderId);
  }

  /**
   * Records a transfer the store found in its GCash account. The store may also
   * enter the number itself when the customer paid without sending one.
   */
  async confirm(id: string, reference: string): Promise<AdminPayment> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const payment = await this.adminPayment(tx, id);
        if (
          payment.status === PaymentStatus.PAID &&
          payment.gcashReference === reference
        )
          return this.payments.toAdminEntity(payment);

        const now = new Date();
        const paid = await tx.payment.updateMany({
          where: {
            id,
            status: PaymentStatus.PENDING,
            OR: [{ gcashReference: null }, { gcashReference: reference }],
          },
          data: {
            status: PaymentStatus.PAID,
            paidAt: now,
            gcashReference: reference,
            gcashSubmittedAt: payment.gcashSubmittedAt ?? now,
            gcashRejectedAt: null,
            gcashExpiresAt: null,
          },
        });
        if (paid.count !== 1) throw new ConflictException(CHANGED);

        const confirmed = await tx.order.updateMany({
          where: { id: payment.orderId, status: OrderStatus.PENDING },
          data: { status: OrderStatus.CONFIRMED },
        });
        // Throwing also undoes the payment update above.
        if (confirmed.count !== 1)
          throw new ConflictException(
            'This order is no longer waiting for payment. If the money arrived, return it through GCash.',
          );
        return this.payments.toAdminEntity(await this.adminPayment(tx, id));
      });
    } catch (error: unknown) {
      if (isDuplicateReference(error))
        throw new ConflictException(
          'That reference number was already used for another order.',
        );
      throw error;
    }
  }

  /** Lets the customer send another number. The order never expires after this. */
  async reject(id: string, reference: string): Promise<AdminPayment> {
    await this.adminPayment(this.prisma, id);
    const rejected = await this.prisma.payment.updateMany({
      where: {
        id,
        status: PaymentStatus.PENDING,
        gcashReference: reference,
        order: { status: OrderStatus.PENDING },
      },
      data: {
        gcashReference: null,
        gcashSubmittedAt: null,
        gcashRejectedAt: new Date(),
      },
    });
    if (rejected.count !== 1) throw new ConflictException(CHANGED);
    return this.payments.toAdminEntity(
      await this.adminPayment(this.prisma, id),
    );
  }

  /**
   * Cancels orders nobody paid for in time. Runs when orders are read, because
   * the API sleeps when idle and could miss a schedule. Orders with a submitted
   * or rejected number are left for the store, since money may have moved.
   */
  async expireUnpaid(): Promise<void> {
    const now = new Date();
    const overdue = {
      provider: PaymentProvider.GCASH,
      status: PaymentStatus.PENDING,
      gcashReference: null,
      gcashExpiresAt: { lte: now },
    };
    const due = await this.prisma.payment.findMany({
      where: overdue,
      select: { id: true, orderId: true },
      take: EXPIRY_BATCH,
    });
    for (const payment of due) {
      await this.prisma.$transaction(async (tx) => {
        const expired = await tx.payment.updateMany({
          where: { id: payment.id, ...overdue },
          data: { status: PaymentStatus.EXPIRED },
        });
        if (expired.count !== 1) return;
        await tx.order.updateMany({
          where: { id: payment.orderId, status: OrderStatus.PENDING },
          data: { status: OrderStatus.CANCELLED },
        });
      });
    }
  }

  private async adminPayment(
    client: Prisma.TransactionClient | PrismaService,
    id: string,
  ) {
    const payment = await client.payment.findUnique({
      where: { id },
      include: ADMIN_PAYMENT_INCLUDE,
    });
    if (!payment) throw new NotFoundException(`Payment "${id}" not found`);
    if (payment.provider !== PaymentProvider.GCASH)
      throw new BadRequestException('This is not a GCash payment');
    return payment;
  }
}
