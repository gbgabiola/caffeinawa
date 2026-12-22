import {
  BadRequestException,
  ConflictException,
  Injectable,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../database/prisma.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import {
  createToken,
  digestToken,
  linkExpiry,
  nextSend,
} from './email-link.js';

export function requiresVerifiedEmail() {
  return process.env.EMAIL_VERIFICATION_ENABLED === 'true';
}

@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: BrevoEmailService,
  ) {}

  async ticket(customer: { id: string; email: string }) {
    // No role claim: this ticket must never satisfy JwtAuthGuard.
    return this.jwt.signAsync(
      {
        sub: customer.id,
        email: customer.email,
        purpose: 'email_verification',
      },
      { algorithm: 'HS256', expiresIn: '15m' },
    );
  }

  async accountTicket(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) throw new UnauthorizedException();
    return { verificationTicket: await this.ticket(customer) };
  }

  async request(ticket: string) {
    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync(ticket, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException(
        'Sign in again to request a verification link.',
      );
    }
    if (!payload || typeof payload !== 'object')
      throw new UnauthorizedException();
    const claims = payload as Record<string, unknown>;
    if (
      claims.purpose !== 'email_verification' ||
      typeof claims.sub !== 'string' ||
      !claims.sub ||
      typeof claims.email !== 'string' ||
      !claims.email ||
      !Number.isSafeInteger(claims.exp) ||
      (claims.exp as number) <= 0
    )
      throw new UnauthorizedException();
    return this.send(claims.sub, claims.email, claims.email);
  }

  async change(customerId: string, password: string, targetEmail: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (
      !customer?.passwordHash ||
      !(await argon2.verify(customer.passwordHash, password))
    )
      throw new UnauthorizedException('Invalid password.');
    if (targetEmail === customer.email)
      throw new BadRequestException('Enter a different email address.');
    return this.send(
      customer.id,
      customer.email,
      targetEmail,
      customer.passwordHash,
    );
  }

  private async send(
    customerId: string,
    sourceEmail: string,
    targetEmail: string,
    confirmedPasswordHash?: string,
  ) {
    const token = createToken();
    const prepared = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE`;
      const customer = await tx.customer.findUnique({
        where: { id: customerId },
      });
      if (!customer || customer.email !== sourceEmail)
        throw new UnauthorizedException(
          'Sign in again to request a verification link.',
        );
      // A password reset may have finished after the password was checked.
      if (
        confirmedPasswordHash !== undefined &&
        customer.passwordHash !== confirmedPasswordHash
      )
        throw new UnauthorizedException('Invalid password.');
      if (targetEmail === sourceEmail && customer.emailVerifiedAt) return false;
      const conflict = await tx.customer.findUnique({
        where: { email: targetEmail },
        select: { id: true },
      });
      if (conflict && conflict.id !== customerId)
        throw new ConflictException('Unable to use that email address.');
      const now = new Date();
      const previous = await tx.emailVerification.findUnique({
        where: { customerId },
      });
      const next = nextSend(previous, now);
      if (next.blocked)
        throw new HttpException(
          next.blocked === 'cooldown'
            ? 'Please wait a minute before requesting another link.'
            : 'Verification limit reached. Please try again in an hour.',
          429,
        );
      const data = {
        sourceEmail,
        email: targetEmail,
        tokenHash: digestToken(token),
        expiresAt: linkExpiry(now),
        requestedAt: now,
        windowStartedAt: next.windowStartedAt,
        sendCount: next.sendCount,
      };
      await tx.emailVerification.upsert({
        where: { customerId },
        create: { customerId, ...data },
        update: data,
      });
      return true;
    });
    if (!prepared) return { alreadyVerified: true };
    // The claim is durable before the network call; failures retain its cooldown.
    await this.email.sendVerification(targetEmail, token);
    return { requested: true };
  }

  async confirm(token: string) {
    const tokenHash = digestToken(token);
    const hint = await this.prisma.emailVerification.findUnique({
      where: { tokenHash },
      select: { customerId: true },
    });
    if (!hint) this.invalid();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${hint.customerId} FOR UPDATE`;
        const verification = await tx.emailVerification.findUnique({
          where: { customerId: hint.customerId },
        });
        const now = new Date();
        if (
          !verification ||
          verification.tokenHash !== tokenHash ||
          !verification.expiresAt ||
          verification.expiresAt <= now
        )
          this.invalid();
        const updated = await tx.customer.updateMany({
          where: { id: hint.customerId, email: verification.sourceEmail },
          data: { email: verification.email, emailVerifiedAt: now },
        });
        if (updated.count !== 1) this.invalid();
        await tx.emailVerification.update({
          where: { customerId: hint.customerId },
          data: { tokenHash: null, expiresAt: null },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Unable to use that email address.');
      throw error;
    }
    return { verified: true };
  }

  private invalid(): never {
    throw new BadRequestException(
      'This verification link is invalid or expired. Request a new link from Sign in.',
    );
  }
}
