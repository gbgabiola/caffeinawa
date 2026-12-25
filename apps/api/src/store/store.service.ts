import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../database/prisma.service.js';
import { isPayMongoEnabled } from '../config/environment.js';

import type { PaymentProvider, StoreOrderingStatus } from '@caffeinawa/types';

const STORE_ID = 'main';

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  private async getPaymentMethods(): Promise<PaymentProvider[]> {
    const gcash = await this.prisma.gcashSettings.findFirst({
      where: { enabled: true },
      select: { id: true },
    });
    return [
      'cash',
      ...(gcash ? (['gcash'] as const) : []),
      ...(isPayMongoEnabled() ? (['paymongo'] as const) : []),
    ];
  }

  async getOrdering(): Promise<StoreOrderingStatus> {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { id: STORE_ID },
    });

    return {
      acceptingOrders: settings?.acceptingOrders ?? false,
      updatedAt: settings?.updatedAt.toISOString() ?? null,
      paymentMethods: await this.getPaymentMethods(),
    };
  }

  async setOrdering(acceptingOrders: boolean): Promise<StoreOrderingStatus> {
    const settings = await this.prisma.storeSettings.upsert({
      where: { id: STORE_ID },
      create: {
        id: STORE_ID,
        acceptingOrders,
      },
      update: {
        acceptingOrders,
      },
    });

    return {
      acceptingOrders: settings.acceptingOrders,
      updatedAt: settings.updatedAt.toISOString(),
      paymentMethods: await this.getPaymentMethods(),
    };
  }

  async assertAcceptingOrders(tx: Prisma.TransactionClient): Promise<void> {
    const settings = await tx.$queryRaw<Array<{ acceptingOrders: boolean }>>`
      SELECT "acceptingOrders"
      FROM "StoreSettings"
      WHERE "id" = ${STORE_ID}
      FOR SHARE
    `;

    if (settings[0]?.acceptingOrders !== true) {
      throw new ConflictException({
        statusCode: 409,
        code: 'ORDERING_CLOSED',
        message: 'We are not accepting new orders right now.',
      });
    }
  }
}
