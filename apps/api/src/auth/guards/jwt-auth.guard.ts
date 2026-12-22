import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../../database/prisma.service.js';
import { requiresVerifiedEmail } from '../email-verification.service.js';

import type { Request } from 'express';

import type { JwtPayload } from '../types/jwt-payload.js';

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

function isJwtPayload(value: unknown): value is JwtPayload {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const payload = value as Record<string, unknown>;

  return (
    typeof payload.sub === 'string' &&
    payload.sub.trim().length > 0 &&
    typeof payload.email === 'string' &&
    payload.email.trim().length > 0 &&
    (payload.role === 'CUSTOMER' || payload.role === 'ADMIN') &&
    typeof payload.exp === 'number' &&
    Number.isSafeInteger(payload.exp) &&
    payload.exp > 0
  );
}

// A password reset signs out every older session. Token times are whole seconds,
// so a sign-in within the same second as the reset still counts as newer.
function issuedBefore(payload: JwtPayload, changedAt: Date | null): boolean {
  if (!changedAt) return false;
  return (payload.iat ?? 0) < Math.floor(changedAt.getTime() / 1000);
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const authorization = request.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    try {
      const payload: unknown = await this.jwtService.verifyAsync(token, {
        algorithms: ['HS256'],
      });

      if (!isJwtPayload(payload)) {
        throw new UnauthorizedException('Invalid access token claims');
      }

      request.user = payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    if (requiresVerifiedEmail()) {
      let customer;
      try {
        customer = await this.prisma.customer.findUnique({
          where: { id: request.user.sub },
          select: {
            email: true,
            emailVerifiedAt: true,
            role: true,
            passwordChangedAt: true,
          },
        });
      } catch {
        throw new ServiceUnavailableException(
          'Unable to check your account right now.',
        );
      }
      if (
        !customer ||
        !customer.emailVerifiedAt ||
        customer.email !== request.user.email ||
        customer.role !== request.user.role ||
        issuedBefore(request.user, customer.passwordChangedAt)
      ) {
        throw new UnauthorizedException(
          'Sign in again and verify your email to continue.',
        );
      }
    }
    return true;
  }
}
