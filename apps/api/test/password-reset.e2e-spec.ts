import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { AppModule } from '../src/app.module.js';
import { BrevoEmailService } from '../src/auth/brevo-email.service.js';
import { EmailVerificationService } from '../src/auth/email-verification.service.js';
import { PasswordResetService } from '../src/auth/password-reset.service.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

const oldPassword = 'OldPassword123!';
const newPassword = 'NewPassword456!';
const delivery = {
  available: vi.fn(),
  sendVerification: vi.fn(),
  sendPasswordReset: vi.fn(),
  sendPasswordChanged: vi.fn(),
};
let oldHash: string;

describe('Password reset (database e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: { id: string; email: string };

  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    oldHash = await argon2.hash(oldPassword);
  });

  beforeEach(async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'false');
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'true');
    delivery.available.mockReset().mockReturnValue(true);
    delivery.sendVerification.mockReset().mockResolvedValue(undefined);
    delivery.sendPasswordReset.mockReset().mockResolvedValue(undefined);
    delivery.sendPasswordChanged.mockReset().mockResolvedValue(undefined);
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BrevoEmailService)
      .useValue(delivery)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    customer = await prisma.customer.create({
      data: {
        email: `reset-${randomUUID()}@example.test`,
        name: 'Reset Customer',
        passwordHash: oldHash,
        emailVerifiedAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    });
  });

  afterEach(async () => {
    try {
      if (prisma && customer)
        await prisma.customer.deleteMany({ where: { id: customer.id } });
    } finally {
      await app?.close();
      vi.unstubAllEnvs();
    }
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/auth/${path}`).send(body);
  const login = (password: string) =>
    post('login', { email: customer.email, password });
  const account = () =>
    prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  const row = () =>
    prisma.passwordReset.findUniqueOrThrow({
      where: { customerId: customer.id },
    });

  // Emails go out after the response, so wait for the send.
  async function requestLink() {
    const sent = delivery.sendPasswordReset.mock.calls.length;
    await post('password/forgot', { email: customer.email }).expect(201);
    await vi.waitFor(() =>
      expect(delivery.sendPasswordReset).toHaveBeenCalledTimes(sent + 1),
    );
    return delivery.sendPasswordReset.mock.calls.at(-1)![1] as string;
  }
  const allowAnotherEmail = () =>
    prisma.passwordReset.update({
      where: { customerId: customer.id },
      data: { requestedAt: new Date(Date.now() - 61_000) },
    });

  it('replaces the password once and stores only a hash of the link token', async () => {
    const token = await requestLink();
    expect(delivery.sendPasswordReset).toHaveBeenCalledWith(
      customer.email,
      token,
    );
    expect((await row()).tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );

    const response = await post('password/reset', {
      token,
      password: newPassword,
    }).expect(201);

    expect(response.body).toEqual({ reset: true });
    await login(oldPassword).expect(401);
    await login(newPassword).expect(201);
    expect(await row()).toMatchObject({ tokenHash: null, expiresAt: null });
    expect(delivery.sendPasswordChanged).toHaveBeenCalledExactlyOnceWith(
      customer.email,
    );
    await post('password/reset', { token, password: oldPassword }).expect(400);
    await login(newPassword).expect(201);
  });

  it('sends the link when the email is typed with capitals', async () => {
    await post('password/forgot', {
      email: customer.email.replace('reset', 'Reset'),
    }).expect(201);
    await vi.waitFor(() =>
      expect(delivery.sendPasswordReset).toHaveBeenCalledExactlyOnceWith(
        customer.email,
        expect.any(String),
      ),
    );
  });

  it('gives an unknown address, a repeat request and a failed email the same answer', async () => {
    delivery.sendPasswordReset.mockRejectedValue(new Error('delivery failed'));
    const known = await post('password/forgot', { email: customer.email });
    await vi.waitFor(() =>
      expect(delivery.sendPasswordReset).toHaveBeenCalledOnce(),
    );
    const repeat = await post('password/forgot', { email: customer.email });
    const unknown = await post('password/forgot', {
      email: `missing-${randomUUID()}@example.test`,
    });

    for (const response of [known, repeat, unknown]) {
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ requested: true });
    }
    expect((await row()).sendCount).toBe(1);
    expect(delivery.sendPasswordReset).toHaveBeenCalledOnce();
  });

  it('answers before the email is sent', async () => {
    let finish!: () => void;
    delivery.sendPasswordReset.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    await post('password/forgot', { email: customer.email }).expect(201);
    await vi.waitFor(() =>
      expect(delivery.sendPasswordReset).toHaveBeenCalledOnce(),
    );
    finish();
  });

  it('says it is unavailable for every address when email is not configured', async () => {
    delivery.available.mockReturnValue(false);
    for (const email of [customer.email, 'missing@example.test'])
      await post('password/forgot', { email }).expect(503);
    expect(delivery.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('sends one email for simultaneous requests and stops at five an hour', async () => {
    const reset = app.get(PasswordResetService);
    await Promise.all([
      reset.request(customer.email),
      reset.request(customer.email),
    ]);
    await vi.waitFor(async () => expect((await row()).sendCount).toBe(1));
    await prisma.passwordReset.update({
      where: { customerId: customer.id },
      data: { requestedAt: new Date(Date.now() - 61_000), sendCount: 5 },
    });
    await reset.request(customer.email);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(delivery.sendPasswordReset).toHaveBeenCalledOnce();
    expect((await row()).sendCount).toBe(5);
  });

  it('accepts only the newest link and lets one of two simultaneous resets win', async () => {
    const first = await requestLink();
    await allowAnotherEmail();
    const second = await requestLink();
    await post('password/reset', {
      token: first,
      password: newPassword,
    }).expect(400);

    const reset = app.get(PasswordResetService);
    const results = await Promise.allSettled([
      reset.reset(second, newPassword),
      reset.reset(second, newPassword),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
  });

  it('rejects an expired link and a link for a previous email address', async () => {
    const token = await requestLink();
    await prisma.passwordReset.update({
      where: { customerId: customer.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await post('password/reset', { token, password: newPassword }).expect(400);

    await prisma.passwordReset.update({
      where: { customerId: customer.id },
      data: { expiresAt: new Date(Date.now() + 60_000) },
    });
    await prisma.customer.update({
      where: { id: customer.id },
      data: { email: `moved-${customer.email}` },
    });
    await post('password/reset', { token, password: newPassword }).expect(400);
    expect((await account()).passwordHash).toBe(oldHash);
  });

  it('signs out sessions opened before the reset', async () => {
    const { body } = await login(oldPassword).expect(201);
    const me = (accessToken: string) =>
      request(app.getHttpServer())
        .get('/api/auth/me')
        .auth(accessToken, { type: 'bearer' });
    await me(body.accessToken).expect(200);
    const token = await requestLink();
    // Token times are whole seconds; move past the second of the sign-in.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    await post('password/reset', { token, password: newPassword }).expect(201);

    await me(body.accessToken).expect(401);
    const fresh = await login(newPassword).expect(201);
    await me(fresh.body.accessToken).expect(200);
  });

  it('cancels an email change started with the old password', async () => {
    const verification = app.get(EmailVerificationService);
    const target = `attacker-${randomUUID()}@example.test`;
    await verification.change(customer.id, oldPassword, target);
    const changeToken = delivery.sendVerification.mock.calls[0]![1] as string;
    const token = await requestLink();

    await post('password/reset', { token, password: newPassword }).expect(201);

    await post('email/confirm', { token: changeToken }).expect(400);
    expect((await account()).email).toBe(customer.email);
  });

  it('verifies an unverified address but keeps an earlier verification date', async () => {
    const verifiedAt = (await account()).emailVerifiedAt;
    await post('password/reset', {
      token: await requestLink(),
      password: newPassword,
    }).expect(201);
    expect((await account()).emailVerifiedAt).toEqual(verifiedAt);

    await prisma.customer.update({
      where: { id: customer.id },
      data: { emailVerifiedAt: null },
    });
    await allowAnotherEmail();
    await login(newPassword).expect(403);
    await post('password/reset', {
      token: await requestLink(),
      password: oldPassword,
    }).expect(201);
    await login(oldPassword).expect(201);
  });
});
