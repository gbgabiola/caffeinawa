import {
  ServiceUnavailableException,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID, createHash } from 'node:crypto';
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
import { PrismaService } from '../src/database/prisma.service.js';
import { BrevoEmailService } from '../src/auth/brevo-email.service.js';
import { EmailVerificationService } from '../src/auth/email-verification.service.js';

const password = 'VerificationPassword123!';
const delivery = { available: () => true, sendVerification: vi.fn() };
let hash: string;
beforeAll(async () => {
  hash = await argon2.hash(password);
});

describe('Email ownership and rollout (isolated database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let verification: EmailVerificationService;
  let customer: { id: string; email: string };
  const ids: string[] = [];
  beforeEach(async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'false');
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'true');
    delivery.sendVerification.mockReset().mockResolvedValue(undefined);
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
    verification = app.get(EmailVerificationService);
    customer = await prisma.customer.create({
      data: {
        email: `verify-${randomUUID()}@example.test`,
        name: 'Verification Customer',
        passwordHash: hash,
      },
    });
    ids.push(customer.id);
  });
  afterEach(async () => {
    try {
      if (prisma)
        await prisma.customer.deleteMany({
          where: { id: { in: ids.splice(0) } },
        });
    } finally {
      await app?.close();
      vi.unstubAllEnvs();
    }
  });
  const rawToken = () =>
    delivery.sendVerification.mock.calls.at(-1)![1] as string;
  async function login() {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: customer.email, password });
  }
  async function prepare() {
    const ticket = await verification.ticket(customer);
    await verification.request(ticket);
    return rawToken();
  }
  async function verifiedAccess(role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER') {
    await prisma.customer.update({
      where: { id: customer.id },
      data: { emailVerifiedAt: new Date(), role },
    });
    const result = await login();
    expect(result.status).toBe(201);
    return result.body.accessToken as string;
  }

  it.each(['CUSTOMER', 'ADMIN'] as const)(
    'requires existing %s accounts to prove ownership and rejects limited tickets as access tokens',
    async (role) => {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { role },
      });
      const result = await login();
      expect(result.status).toBe(403);
      expect(result.body.code).toBe('EMAIL_VERIFICATION_REQUIRED');
      expect(result.body).not.toHaveProperty('accessToken');
      const ticket = result.body.verificationTicket;
      expect(app.get(JwtService).decode(ticket)).not.toHaveProperty('role');
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .auth(ticket, { type: 'bearer' })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/auth/email/request')
        .send({ ticket })
        .expect(201);
      expect(delivery.sendVerification).toHaveBeenCalledOnce();
      const row = await prisma.emailVerification.findUniqueOrThrow({
        where: { customerId: customer.id },
      });
      expect(row.tokenHash).toBe(
        createHash('sha256').update(rawToken()).digest('hex'),
      );
      expect(JSON.stringify(row)).not.toContain(rawToken());
      expect(
        (
          await prisma.customer.findUniqueOrThrow({
            where: { id: customer.id },
          })
        ).emailVerifiedAt,
      ).toBeNull();
    },
  );

  it('registers an unverified account with a limited ticket and no access token or password hash', async () => {
    const email = `registration-${randomUUID()}@example.test`;
    const result = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'New Customer', email, password })
      .expect(201);
    ids.push(result.body.id);
    expect(result.body.verificationTicket).toBeTypeOf('string');
    expect(result.body).not.toHaveProperty('passwordHash');
    expect(result.body).not.toHaveProperty('accessToken');
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(403);
  });

  it('does not accept normal access tokens, expired tickets or signed tickets without exp as resend grants', async () => {
    const jwt = app.get(JwtService);
    for (const ticket of [
      await jwt.signAsync({
        sub: customer.id,
        email: customer.email,
        role: 'CUSTOMER',
      }),
      await jwt.signAsync(
        {
          sub: customer.id,
          email: customer.email,
          purpose: 'email_verification',
        },
        { expiresIn: -1 },
      ),
      await new JwtService({ secret: process.env.JWT_SECRET }).signAsync({
        sub: customer.id,
        email: customer.email,
        purpose: 'email_verification',
      }),
    ]) {
      await expect(verification.request(ticket)).rejects.toMatchObject({
        status: 401,
      });
    }
    expect(delivery.sendVerification).not.toHaveBeenCalled();
  });

  it('confirms once under concurrent requests and preserves the winning verification timestamp', async () => {
    const token = await prepare();
    const results = await Promise.allSettled([
      verification.confirm(token),
      verification.confirm(token),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const current = await prisma.customer.findUniqueOrThrow({
      where: { id: customer.id },
    });
    expect(current.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(verification.confirm(token)).rejects.toMatchObject({
      status: 400,
    });
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }))
        .emailVerifiedAt,
    ).toEqual(current.emailVerifiedAt);
    expect((await login()).status).toBe(201);
  });

  it('rejects expired links and does not consume a valid link through GET', async () => {
    const token = await prepare();
    await request(app.getHttpServer())
      .get(`/api/auth/email/confirm?token=${token}`)
      .expect(404);
    await prisma.emailVerification.update({
      where: { customerId: customer.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(verification.confirm(token)).rejects.toMatchObject({
      status: 400,
    });
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }))
        .emailVerifiedAt,
    ).toBeNull();
  });

  it('serializes concurrent sends and invalidates the old link after a later resend', async () => {
    const ticket = await verification.ticket(customer);
    const results = await Promise.allSettled([
      verification.request(ticket),
      verification.request(ticket),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(delivery.sendVerification).toHaveBeenCalledOnce();
    const old = rawToken();
    await prisma.emailVerification.update({
      where: { customerId: customer.id },
      data: { requestedAt: new Date(Date.now() - 61000) },
    });
    await verification.request(ticket);
    const latest = rawToken();
    expect(latest).not.toBe(old);
    await expect(verification.confirm(old)).rejects.toMatchObject({
      status: 400,
    });
    await expect(verification.confirm(latest)).resolves.toEqual({
      verified: true,
    });
  });

  it('retains the durable cooldown after an uncertain delivery and never retries automatically', async () => {
    delivery.sendVerification.mockRejectedValueOnce(
      new ServiceUnavailableException('Delivery unavailable'),
    );
    const ticket = await verification.ticket(customer);
    await request(app.getHttpServer())
      .post('/api/auth/email/request')
      .send({ ticket })
      .expect(503);
    await request(app.getHttpServer())
      .post('/api/auth/email/request')
      .send({ ticket })
      .expect(429);
    expect(delivery.sendVerification).toHaveBeenCalledOnce();
    expect(
      (
        await prisma.emailVerification.findUniqueOrThrow({
          where: { customerId: customer.id },
        })
      ).sendCount,
    ).toBe(1);
  });

  it('enforces the hourly limit and opens a new window after an hour', async () => {
    await prepare();
    await prisma.emailVerification.update({
      where: { customerId: customer.id },
      data: { requestedAt: new Date(Date.now() - 61000), sendCount: 5 },
    });
    await expect(
      verification.request(await verification.ticket(customer)),
    ).rejects.toMatchObject({ status: 429 });
    await prisma.emailVerification.update({
      where: { customerId: customer.id },
      data: { windowStartedAt: new Date(Date.now() - 3601000) },
    });
    await verification.request(await verification.ticket(customer));
    expect(
      (
        await prisma.emailVerification.findUniqueOrThrow({
          where: { customerId: customer.id },
        })
      ).sendCount,
    ).toBe(1);
  });

  it('ignores capitals when changing the email', async () => {
    const access = await verifiedAccess();
    const change = (email: string) =>
      request(app.getHttpServer())
        .post('/api/auth/email/change')
        .auth(access, { type: 'bearer' })
        .send({ email, password });
    await change(customer.email.toUpperCase()).expect(400);
    expect(delivery.sendVerification).not.toHaveBeenCalled();

    const target = `Changed-${randomUUID()}@Example.test`;
    await change(target).expect(201);
    await verification.confirm(rawToken());
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }))
        .email,
    ).toBe(target.toLowerCase());
  });

  it('keeps the current email until password-protected confirmation and rejects old access tokens afterward', async () => {
    const access = await verifiedAccess();
    const source = customer.email;
    const target = `changed-${randomUUID()}@example.test`;
    const ticket = await verification.ticket(customer);
    await request(app.getHttpServer())
      .post('/api/auth/email/change')
      .auth(access, { type: 'bearer' })
      .send({ email: target, password: 'wrong' })
      .expect(401);
    expect(delivery.sendVerification).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/api/auth/email/change')
      .auth(access, { type: 'bearer' })
      .send({ email: target, password })
      .expect(201);
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }))
        .email,
    ).toBe(source);
    await verification.confirm(rawToken());
    const current = await prisma.customer.findUniqueOrThrow({
      where: { id: customer.id },
    });
    expect(current.email).toBe(target);
    expect(current.emailVerifiedAt).toBeInstanceOf(Date);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(access, { type: 'bearer' })
      .expect(401);
    await expect(verification.request(ticket)).rejects.toMatchObject({
      status: 401,
    });
    customer.email = target;
    expect((await login()).status).toBe(201);
  });

  it('blocks direct customer and admin email edits while allowing name edits', async () => {
    const access = await verifiedAccess('ADMIN');
    for (const path of [
      '/api/customers/me',
      `/api/admin/customers/${customer.id}`,
    ]) {
      await request(app.getHttpServer())
        .patch(path)
        .auth(access, { type: 'bearer' })
        .send({ email: 'bypass@example.test' })
        .expect(400);
    }
    await request(app.getHttpServer())
      .patch('/api/customers/me')
      .auth(access, { type: 'bearer' })
      .send({ name: 'Updated' })
      .expect(200);
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }))
        .email,
    ).toBe(customer.email);
  });

  it('lets the admin verify before enforcement, then rejects unverified pre-rollout access tokens', async () => {
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'false');
    await prisma.customer.update({
      where: { id: customer.id },
      data: { role: 'ADMIN' },
    });
    const result = await login();
    expect(result.status).toBe(201);
    const access = result.body.accessToken;
    const grant = await request(app.getHttpServer())
      .post('/api/auth/email/ticket')
      .auth(access, { type: 'bearer' })
      .expect(201);
    await verification.request(grant.body.verificationTicket);
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'true');
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(access, { type: 'bearer' })
      .expect(401);
    await verification.confirm(rawToken());
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(access, { type: 'bearer' })
      .expect(200);
  });

  it('rolls back a competing email claim without consuming the losing link', async () => {
    const other = await prisma.customer.create({
      data: {
        name: 'Other Customer',
        email: `other-${randomUUID()}@example.test`,
        passwordHash: hash,
        emailVerifiedAt: new Date(),
      },
    });
    ids.push(other.id);
    await prisma.customer.update({
      where: { id: customer.id },
      data: { emailVerifiedAt: new Date() },
    });
    const target = `shared-${randomUUID()}@example.test`;
    await verification.change(customer.id, password, target);
    const first = rawToken();
    await verification.change(other.id, password, target);
    const second = rawToken();
    const results = await Promise.allSettled([
      verification.confirm(first),
      verification.confirm(second),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const loser = results[0]!.status === 'rejected' ? customer : other;
    const loserToken = results[0]!.status === 'rejected' ? first : second;
    expect(
      (await prisma.customer.findUniqueOrThrow({ where: { id: loser.id } }))
        .email,
    ).toBe(loser.email);
    expect(
      (
        await prisma.emailVerification.findUniqueOrThrow({
          where: { customerId: loser.id },
        })
      ).tokenHash,
    ).toBe(createHash('sha256').update(loserToken).digest('hex'));
  });
});
