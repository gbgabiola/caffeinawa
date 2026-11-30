import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';
describe('Site settings permissions and concurrency', () => {
  let app: INestApplication,
    prisma: PrismaService,
    admin: string,
    customer: string;
  let original: Prisma.SiteSettingsGetPayload<object> | null;
  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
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
    original = await prisma.siteSettings.findUnique({ where: { id: 'main' } });
    const jwt = app.get(JwtService);
    admin = await jwt.signAsync({
      sub: 'settings-admin',
      email: 'admin@example.com',
      role: 'ADMIN',
    });
    customer = await jwt.signAsync({
      sub: 'settings-customer',
      email: 'customer@example.com',
      role: 'CUSTOMER',
    });
  });
  afterAll(async () => {
    try {
      if (prisma) {
        if (original)
          await prisma.siteSettings.upsert({
            where: { id: 'main' },
            create: original,
            update: original,
          });
        else await prisma.siteSettings.deleteMany({ where: { id: 'main' } });
      }
    } finally {
      await app?.close();
    }
  });
  it('publishes content without authentication and prevents customer writes', async () => {
    await request(app.getHttpServer())
      .get('/api/site/settings')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    await request(app.getHttpServer())
      .patch('/api/admin/site/settings')
      .send(DEFAULT_SITE_SETTINGS)
      .expect(401);
    await request(app.getHttpServer())
      .patch('/api/admin/site/settings')
      .auth(customer, { type: 'bearer' })
      .send(DEFAULT_SITE_SETTINGS)
      .expect(403);
  });
  it('rejects unknown fields before writing', async () => {
    await request(app.getHttpServer())
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({ ...DEFAULT_SITE_SETTINGS, acceptingOrders: true })
      .expect(400);
  });
  it('saves, hides and preserves optional social links for older clients', async () => {
    const server = app.getHttpServer();
    const { body: current } = await request(server)
      .get('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    const { updatedAt: _updated, ...input } = current;
    const { body: saved } = await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({
        ...input,
        instagramUrl: 'https://instagram.com/caffeinawa',
        tiktokUrl: '',
        xUrl: 'https://x.com/caffeinawa',
      })
      .expect(200);
    const {
      updatedAt: _time,
      instagramUrl: _ig,
      tiktokUrl: _tt,
      xUrl: _x,
      ...legacy
    } = saved;
    const { body: preserved } = await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send(legacy)
      .expect(200);
    expect(preserved.instagramUrl).toBe(saved.instagramUrl);
    expect(preserved.xUrl).toBe(saved.xUrl);
    expect(preserved.tiktokUrl).toBe('');
    await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({
        ...legacy,
        revision: preserved.revision,
        xUrl: 'https://evil.example/profile',
      })
      .expect(400);
  });
  it('publishes selected Facebook posts, preserves omitted fields and allows clearing', async () => {
    const server = app.getHttpServer();
    const { body: current } = await request(server)
      .get('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    const { updatedAt: _updated, ...input } = current;
    const url = 'https://www.facebook.com/caffeinawa/posts/pfbidSynthetic';
    const { body: saved } = await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({ ...input, facebookPostUrl1: url })
      .expect(200);
    const { body: published } = await request(server)
      .get('/api/site/settings')
      .expect(200);
    expect(published.facebookPostUrl1).toBe(url);
    const {
      updatedAt: _time,
      facebookPostUrl1: _one,
      facebookPostUrl2: _two,
      facebookPostUrl3: _three,
      ...legacy
    } = saved;
    const { body: preserved } = await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send(legacy)
      .expect(200);
    expect(preserved.facebookPostUrl1).toBe(url);
    await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({
        ...legacy,
        revision: preserved.revision,
        facebookPostUrl1: 'https://evil.example/post',
      })
      .expect(400);
    const { body: cleared } = await request(server)
      .patch('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .send({ ...legacy, revision: preserved.revision, facebookPostUrl1: '' })
      .expect(200);
    expect(cleared.facebookPostUrl1).toBe('');
  });
  it('allows exactly one concurrent save and preserves the winning content', async () => {
    const { body: current } = await request(app.getHttpServer())
      .get('/api/admin/site/settings')
      .auth(admin, { type: 'bearer' })
      .expect(200);
    const { updatedAt: _updatedAt, ...input } = current;
    const results = await Promise.all(
      ['First location', 'Second location'].map((location) =>
        request(app.getHttpServer())
          .patch('/api/admin/site/settings')
          .auth(admin, { type: 'bearer' })
          .send({ ...input, location }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results.find((r) => r.status === 200)!;
    const { body: saved } = await request(app.getHttpServer())
      .get('/api/site/settings')
      .expect(200);
    expect(saved.location).toBe(winner.body.location);
    expect(saved.revision).toBe(current.revision + 1);
  });
});
