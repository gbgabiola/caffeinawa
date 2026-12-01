import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';

import { PrismaService } from '../database/prisma.service.js';
import {
  EmailVerificationService,
  requiresVerifiedEmail,
} from './email-verification.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly verification: EmailVerificationService,
    private readonly emailDelivery: BrevoEmailService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await argon2.hash(dto.password);

    try {
      const customer = await this.prisma.customer.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      return requiresVerifiedEmail()
        ? {
            ...customer,
            verificationTicket: await this.verification.ticket(customer),
          }
        : customer;
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Customer email already exists');
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const customer = await this.prisma.customer.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (!customer || !customer.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await argon2.verify(
      customer.passwordHash,
      dto.password,
    );

    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (requiresVerifiedEmail() && !customer.emailVerifiedAt) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email before signing in.',
        verificationTicket: await this.verification.ticket(customer),
      });
    }

    const accessToken = await this.jwtService.signAsync({
      sub: customer.id,
      email: customer.email,
      role: customer.role,
    });

    return {
      accessToken,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        role: customer.role,
        emailVerified: Boolean(customer.emailVerifiedAt),
        emailVerificationRequired: requiresVerifiedEmail(),
        emailVerificationAvailable: this.emailDelivery.available(),
      },
    };
  }

  async me(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: {
        id: customerId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        emailVerifiedAt: true,
      },
    });

    if (!customer) {
      throw new UnauthorizedException('Customer account not found');
    }

    const { emailVerifiedAt, ...publicCustomer } = customer;
    return {
      ...publicCustomer,
      emailVerified: Boolean(emailVerifiedAt),
      emailVerificationRequired: requiresVerifiedEmail(),
      emailVerificationAvailable: this.emailDelivery.available(),
    };
  }
}
