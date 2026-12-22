import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../database/prisma.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

afterEach(() => vi.unstubAllEnvs());
const prisma = { customer: { findUnique: vi.fn() } };

const jwtService = new JwtService({
  secret: 'unit-test-jwt-secret',
});

function makeRequest(token: string) {
  const request: {
    headers: { authorization: string };
    user?: unknown;
  } = {
    headers: {
      authorization: `Bearer ${token}`,
    },
  };

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { request, context };
}

describe('JwtAuthGuard claims validation', () => {
  it.each(['CUSTOMER', 'ADMIN'])('accepts valid %s claims', async (role) => {
    const payload = {
      sub: 'customer-1',
      email: 'customer@example.com',
      role,
    };

    const token = await jwtService.signAsync(payload, {
      expiresIn: '15m',
    });

    const { request, context } = makeRequest(token);
    const guard = new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    );

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(request.user).toMatchObject(payload);
  });

  it.each([
    {},
    { sub: 'customer-1' },
    {
      sub: '',
      email: 'customer@example.com',
      role: 'CUSTOMER',
    },
    {
      sub: '   ',
      email: 'customer@example.com',
      role: 'CUSTOMER',
    },
    {
      sub: 123,
      email: 'customer@example.com',
      role: 'CUSTOMER',
    },
    {
      sub: 'customer-1',
      email: '',
      role: 'CUSTOMER',
    },
    {
      sub: 'customer-1',
      email: 'customer@example.com',
      role: 'SUPERADMIN',
    },
  ])('rejects signed tokens with invalid claims: %o', async (payload) => {
    const token = await jwtService.signAsync(payload, {
      expiresIn: '15m',
    });

    const { request, context } = makeRequest(token);
    const guard = new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    );

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(request.user).toBeUndefined();
  });

  it('rejects a token signed with another algorithm', async () => {
    const token = await jwtService.signAsync(
      {
        sub: 'customer-1',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      },
      {
        algorithm: 'HS384',
        expiresIn: '15m',
      },
    );

    const { context } = makeRequest(token);
    const guard = new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    );

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a signed token without an expiry', async () => {
    const token = await jwtService.signAsync({
      sub: 'customer-1',
      email: 'customer@example.com',
      role: 'CUSTOMER',
    });

    const { request, context } = makeRequest(token);
    const guard = new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    );

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(request.user).toBeUndefined();
  });

  it('rejects an expired token', async () => {
    const token = await jwtService.signAsync(
      {
        sub: 'customer-1',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      },
      {
        expiresIn: -1,
      },
    );

    const { request, context } = makeRequest(token);
    const guard = new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    );

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(request.user).toBeUndefined();
  });
});

describe('JwtAuthGuard email enforcement', () => {
  async function check(record: unknown) {
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'true');
    prisma.customer.findUnique.mockResolvedValue(record);
    const token = await jwtService.signAsync(
      { sub: 'customer-1', email: 'customer@example.com', role: 'CUSTOMER' },
      { expiresIn: '15m' },
    );
    return new JwtAuthGuard(
      jwtService,
      prisma as unknown as PrismaService,
    ).canActivate(makeRequest(token).context);
  }
  it('accepts the current verified account', async () => {
    await expect(
      check({
        email: 'customer@example.com',
        emailVerifiedAt: new Date(),
        role: 'CUSTOMER',
      }),
    ).resolves.toBe(true);
  });
  it.each([
    null,
    { email: 'customer@example.com', emailVerifiedAt: null, role: 'CUSTOMER' },
    { email: 'new@example.com', emailVerifiedAt: new Date(), role: 'CUSTOMER' },
    {
      email: 'customer@example.com',
      emailVerifiedAt: new Date(),
      role: 'ADMIN',
    },
  ])(
    'rejects old tokens for missing, unverified or changed accounts',
    async (record) => {
      await expect(check(record)).rejects.toMatchObject({ status: 401 });
    },
  );
  it('rejects tokens issued before the password was reset, but not later ones', async () => {
    const account = {
      email: 'customer@example.com',
      emailVerifiedAt: new Date(),
      role: 'CUSTOMER',
    };
    await expect(
      check({ ...account, passwordChangedAt: new Date(Date.now() + 5000) }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      check({ ...account, passwordChangedAt: new Date() }),
    ).resolves.toBe(true);
    await expect(check({ ...account, passwordChangedAt: null })).resolves.toBe(
      true,
    );
  });
  it('does not log users out because the database is unavailable', async () => {
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'true');
    prisma.customer.findUnique.mockRejectedValueOnce(
      new Error('database down'),
    );
    const token = await jwtService.signAsync(
      { sub: 'customer-1', email: 'customer@example.com', role: 'CUSTOMER' },
      { expiresIn: '15m' },
    );
    await expect(
      new JwtAuthGuard(
        jwtService,
        prisma as unknown as PrismaService,
      ).canActivate(makeRequest(token).context),
    ).rejects.toMatchObject({ status: 503 });
  });
});
