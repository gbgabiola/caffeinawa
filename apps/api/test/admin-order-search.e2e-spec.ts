import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

describe('Admin search by order reference (database e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let customerId: string | undefined;
  const orderId = randomUUID();
  const otherOrderId = randomUUID();
  const reference = orderId.slice(0, 8).toUpperCase();
  const suffix = randomUUID();

  beforeAll(async () => {
    assertTestDatabaseEnvironment();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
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

    const customer = await prisma.customer.create({
      data: {
        name: 'Reference Search',
        email: `reference-search-${suffix}@example.com`,
        role: 'ADMIN',
      },
    });
    customerId = customer.id;
    for (const id of [orderId, otherOrderId]) {
      await prisma.order.create({
        data: {
          id,
          customerId,
          total: '150.00',
          payments: { create: { provider: 'CASH', amount: '150.00' } },
        },
      });
    }

    token = await app.get(JwtService).signAsync({
      sub: customer.id,
      email: customer.email,
      role: 'ADMIN',
    });
  });

  afterAll(async () => {
    if (prisma && customerId) {
      await prisma.payment.deleteMany({ where: { order: { customerId } } });
      await prisma.order.deleteMany({ where: { customerId } });
      await prisma.customer.deleteMany({ where: { id: customerId } });
    }
    await app?.close();
  });

  const search = async (resource: 'orders' | 'payments', text: string) => {
    const response = await request(app.getHttpServer())
      .get(`/api/admin/${resource}`)
      .query({ search: text })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    return (response.body.data as { id: string; orderId?: string }[])
      .map((row) => row.orderId ?? row.id)
      .sort();
  };

  describe.each(['orders', 'payments'] as const)('%s', (resource) => {
    it.each([
      ['the reference', reference],
      ['the reference in lower case', reference.toLowerCase()],
      ['the reference with spaces around it', ` ${reference} `],
      ['the full order ID', orderId],
    ])('finds one order by %s', async (_label, text) => {
      expect(await search(resource, text)).toEqual([orderId]);
    });

    it('does not match part of a reference', async () => {
      expect(await search(resource, reference.slice(0, 7))).not.toContain(
        orderId,
      );
    });

    it('still finds orders by customer email', async () => {
      expect(await search(resource, suffix)).toEqual(
        [orderId, otherOrderId].sort(),
      );
    });
  });
});
