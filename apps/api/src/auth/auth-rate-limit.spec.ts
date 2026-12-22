import {
  UnauthorizedException,
  ValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { BrevoEmailService } from './brevo-email.service.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';
import { TurnstileService } from './turnstile.service.js';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

describe('Authentication rate limits', () => {
  let app: INestApplication;

  const authService = {
    register: vi.fn(),
    login: vi.fn(),
    me: vi.fn(),
  };

  const passwordReset = { request: vi.fn(), reset: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubEnv('BREVO_API_KEY', '');
    vi.stubEnv('AUTH_CLIENT_IP_SOURCE', 'socket');
    vi.stubEnv('TURNSTILE_ENABLED', 'false');
    vi.stubEnv('EMAIL_VERIFICATION_ENABLED', 'false');
    vi.stubEnv('RENDER', 'false');
    vi.stubEnv('RENDER_SERVICE_TYPE', 'web');

    authService.register.mockResolvedValue({
      id: 'customer-1',
      name: 'Test Customer',
      email: 'customer@example.com',
    });

    authService.login.mockResolvedValue({
      accessToken: 'test-token',
      customer: {
        id: 'customer-1',
        name: 'Test Customer',
        email: 'customer@example.com',
        role: 'CUSTOMER',
      },
    });

    const module = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          {
            name: 'default',
            ttl: 60_000,
            limit: 10,
          },
        ]),
      ],
      controllers: [AuthController, PasswordResetController],
      providers: [
        BrevoEmailService,
        { provide: PasswordResetService, useValue: passwordReset },
        TurnstileService,
        AuthThrottlerGuard,
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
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
  });

  afterEach(async () => {
    await app?.close();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function enableRenderEdgeMode() {
    vi.stubEnv('AUTH_CLIENT_IP_SOURCE', 'render-cloudflare');
    vi.stubEnv('RENDER', 'true');
    vi.stubEnv('RENDER_SERVICE_TYPE', 'web');
  }

  it('gives different edge clients separate buckets and ignores forged XFF', async () => {
    enableRenderEdgeMode();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('CF-Connecting-IP', '198.51.100.1')
        .set('X-Forwarded-For', `203.0.113.${attempt + 1}`)
        .set('True-Client-IP', `203.0.113.${attempt + 1}`)
        .send({ email: 'customer@example.com', password: 'TestPassword123!' })
        .expect(201);
    }
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('CF-Connecting-IP', '198.51.100.1')
      .set('X-Forwarded-For', '192.0.2.10')
      .send({ email: 'customer@example.com', password: 'TestPassword123!' })
      .expect(429);
    const otherClient = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('CF-Connecting-IP', '203.0.113.1')
      .send({ email: 'customer@example.com', password: 'TestPassword123!' })
      .expect(201);
    expect(otherClient.headers['x-ratelimit-remaining']).toBe('9');
    expect(authService.login).toHaveBeenCalledTimes(11);
  });

  it('retains IPv6 subnet grouping for edge clients', async () => {
    enableRenderEdgeMode();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('CF-Connecting-IP', '2001:db8:abcd:1200::1')
        .send({ email: 'customer@example.com', password: 'TestPassword123!' })
        .expect(201);
    }
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('CF-Connecting-IP', '2001:db8:abcd:1200::2')
      .send({ email: 'customer@example.com', password: 'TestPassword123!' })
      .expect(429);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('CF-Connecting-IP', '2001:db8:ffff::1')
      .send({ email: 'customer@example.com', password: 'TestPassword123!' })
      .expect(201);
  });

  it.each([undefined, 'not-an-ip', '198.51.100.1,203.0.113.1'])(
    'fails closed for an invalid edge header: %s',
    async (ip) => {
      enableRenderEdgeMode();
      const req = request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '198.51.100.1');
      if (ip !== undefined) req.set('CF-Connecting-IP', ip);
      const response = await req
        .send({ email: 'customer@example.com', password: 'TestPassword123!' })
        .expect(503);
      expect(response.body.message).toBe(
        'Authentication temporarily unavailable',
      );
      expect(authService.login).not.toHaveBeenCalled();
    },
  );

  it('rejects an empty login body before calling authentication', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({})
      .expect(400);
    expect(response.headers['x-ratelimit-remaining']).toBe('9');
    expect(authService.login).not.toHaveBeenCalled();
  });

  it('allows ordinary login requests', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'customer@example.com',
        password: 'TestPassword123!',
      })
      .expect(201);

    expect(response.body.accessToken).toBe('test-token');
    expect(authService.login).toHaveBeenCalledOnce();
  });

  it('limits login attempts and stops calling the service', async () => {
    authService.login.mockRejectedValue(
      new UnauthorizedException('Invalid email or password'),
    );

    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'customer@example.com',
          password: 'WrongPassword123!',
        })
        .expect(401);
    }

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'customer@example.com',
        password: 'WrongPassword123!',
      })
      .expect(429);

    expect(response.headers['retry-after']).toBeDefined();
    expect(authService.login).toHaveBeenCalledTimes(10);
  });

  it('limits registration without exhausting the login limit', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          name: 'Test Customer',
          email: `customer-${attempt}@example.com`,
          password: 'TestPassword123!',
        })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Test Customer',
        email: 'another@example.com',
        password: 'TestPassword123!',
      })
      .expect(429);

    expect(authService.register).toHaveBeenCalledTimes(5);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'customer@example.com',
        password: 'TestPassword123!',
      })
      .expect(201);
  });

  it('does not trust arbitrary forwarding headers by default', async () => {
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', `198.51.100.${attempt + 1}`)
        .set('CF-Connecting-IP', `203.0.113.${attempt + 1}`)
        .send({
          email: 'customer@example.com',
          password: 'TestPassword123!',
        })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.100')
      .set('CF-Connecting-IP', '198.51.100.100')
      .send({
        email: 'customer@example.com',
        password: 'TestPassword123!',
      })
      .expect(429);

    expect(authService.login).toHaveBeenCalledTimes(10);
  });
  it('rejects a missing CAPTCHA before attempting registration or login', async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'true');
    for (const endpoint of ['register', 'login']) {
      await request(app.getHttpServer())
        .post(`/api/auth/${endpoint}`)
        .send({
          ...(endpoint === 'register' ? { name: 'Test' } : {}),
          email: 'test@example.com',
          password: 'TestPassword123!',
        })
        .expect(400);
    }
    expect(authService.register).not.toHaveBeenCalled();
    expect(authService.login).not.toHaveBeenCalled();
  });

  it('never exposes the Turnstile secret in public configuration', async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'true');
    vi.stubEnv('TURNSTILE_SITE_KEY', 'public-key');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-key');
    const result = await request(app.getHttpServer())
      .get('/api/auth/security')
      .expect(200);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body).toEqual({
      enabled: true,
      siteKey: 'public-key',
      emailVerificationRequired: false,
      passwordResetAvailable: false,
    });
  });

  it('reports password reset as available once email delivery is configured', async () => {
    vi.stubEnv('BREVO_API_KEY', 'private-key');
    vi.stubEnv('EMAIL_FROM_NAME', 'Caffeinawa');
    vi.stubEnv('EMAIL_FROM_ADDRESS', 'sender@example.test');
    const result = await request(app.getHttpServer())
      .get('/api/auth/security')
      .expect(200);
    expect(result.body.passwordResetAvailable).toBe(true);
    expect(JSON.stringify(result.body)).not.toContain('private-key');
  });

  it('requires a password reset challenge that a login challenge cannot satisfy', async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'true');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-key');
    vi.stubEnv('WEB_URL', 'https://caffeinawa.pages.dev');
    const forgot = (body: object) =>
      request(app.getHttpServer()).post('/api/auth/password/forgot').send(body);
    const solved = (action: string) =>
      Response.json({
        success: true,
        hostname: 'caffeinawa.pages.dev',
        action,
      });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(solved('login'))
        .mockResolvedValueOnce(solved('password_reset')),
    );
    const input = { email: 'test@example.com', turnstileToken: 'token' };
    await forgot({ email: input.email }).expect(400);
    await forgot(input).expect(400);
    expect(passwordReset.request).not.toHaveBeenCalled();
    await forgot(input).expect(201);
    expect(passwordReset.request).toHaveBeenCalledExactlyOnceWith(input.email);
  });

  it('limits password reset requests and attempts per client', async () => {
    for (const [path, body, limit] of [
      ['forgot', { email: 'test@example.com' }, 5],
      ['reset', { token: 'a'.repeat(64), password: 'NewPassword123!' }, 10],
    ] as const) {
      for (let attempt = 0; attempt < limit; attempt += 1)
        await request(app.getHttpServer())
          .post(`/api/auth/password/${path}`)
          .send(body)
          .expect(201);
      await request(app.getHttpServer())
        .post(`/api/auth/password/${path}`)
        .send(body)
        .expect(429);
    }
    expect(passwordReset.request).toHaveBeenCalledTimes(5);
    expect(passwordReset.reset).toHaveBeenCalledTimes(10);
  });

  it.each([
    { token: 'short', password: 'NewPassword123!' },
    { token: 'a'.repeat(64), password: 'short' },
    { token: 'a'.repeat(64), password: 'x'.repeat(129) },
  ])('rejects an invalid reset body: %o', async (body) => {
    await request(app.getHttpServer())
      .post('/api/auth/password/reset')
      .send(body)
      .expect(400);
    expect(passwordReset.reset).not.toHaveBeenCalled();
  });

  it('allows a valid login challenge once and rejects its replay', async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'true');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-key');
    vi.stubEnv('WEB_URL', 'https://caffeinawa.pages.dev');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            success: true,
            hostname: 'caffeinawa.pages.dev',
            action: 'login',
          }),
        )
        .mockResolvedValueOnce(
          Response.json({
            success: false,
            'error-codes': ['timeout-or-duplicate'],
          }),
        ),
    );
    const input = {
      email: 'test@example.com',
      password: 'TestPassword123!',
      turnstileToken: 'token',
    };
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(input)
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(input)
      .expect(400);
    expect(authService.login).toHaveBeenCalledOnce();
  });
});
