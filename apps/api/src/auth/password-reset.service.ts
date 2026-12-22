import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as argon2 from 'argon2';

import { PrismaService } from '../database/prisma.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import {
  createToken,
  digestToken,
  linkExpiry,
  nextSend,
} from './email-link.js';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: BrevoEmailService,
  ) {}

  // Every address gets the same answer, so this never reveals who has an account.
  async request(email: string) {
    if (!this.email.available())
      throw new ServiceUnavailableException(
        'Password reset is unavailable right now.',
      );
    const customer = await this.prisma.customer.findUnique({
      where: { email },
      select: { id: true, passwordHash: true },
    });
    // Not awaited: the time taken to send would reveal the account.
    if (customer?.passwordHash)
      void this.send(customer.id, email).catch(() =>
        this.logger.warn({ event: 'password_reset_request_failed' }),
      );
    return { requested: true };
  }

  private async send(customerId: string, email: string) {
    const token = createToken();
    const prepared = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE`;
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
        select: { email: true },
      });
      if (customer?.email !== email) return false;
      const now = new Date();
      const next = nextSend(
        await tx.passwordReset.findUnique({ where: { customerId } }),
        now,
      );
      if (next.blocked) return false;
      const data = {
        email,
        tokenHash: digestToken(token),
        expiresAt: linkExpiry(now),
        requestedAt: now,
        windowStartedAt: next.windowStartedAt,
        sendCount: next.sendCount,
      };
      await tx.passwordReset.upsert({
        where: { customerId },
        create: { customerId, ...data },
        update: data,
      });
      return true;
    });
    if (prepared) await this.email.sendPasswordReset(email, token);
  }

  async reset(token: string, password: string) {
    const tokenHash = digestToken(token);
    const hint = await this.prisma.passwordReset.findUnique({
      where: { tokenHash },
      select: { customerId: true, expiresAt: true },
    });
    // Reject bad links before doing any expensive password hashing.
    if (!hint?.expiresAt || hint.expiresAt <= new Date()) this.invalid();
    const passwordHash = await argon2.hash(password);

    const email = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${hint.customerId} FOR UPDATE`;
      const reset = await tx.passwordReset.findUnique({
        where: { customerId: hint.customerId },
        include: {
          customer: { select: { email: true, emailVerifiedAt: true } },
        },
      });
      const now = new Date();
      if (
        reset?.tokenHash !== tokenHash ||
        !reset.expiresAt ||
        reset.expiresAt <= now ||
        reset.customer.email !== reset.email
      )
        this.invalid();
      await tx.customer.update({
        where: { id: hint.customerId },
        data: {
          passwordHash,
          passwordChangedAt: now,
          // Opening the emailed link proves the address belongs to them.
          emailVerifiedAt: reset.customer.emailVerifiedAt ?? now,
        },
      });
      await tx.passwordReset.update({
        where: { customerId: hint.customerId },
        data: { tokenHash: null, expiresAt: null },
      });
      // Someone with the old password may have started an email change.
      await tx.emailVerification.updateMany({
        where: { customerId: hint.customerId },
        data: { tokenHash: null, expiresAt: null },
      });
      return reset.email;
    });

    // The password has already changed, so a failed notice is only logged.
    void this.email.sendPasswordChanged(email).catch(() => undefined);
    return { reset: true };
  }

  private invalid(): never {
    throw new BadRequestException(
      'This password reset link is invalid or expired. Request a new link.',
    );
  }
}
