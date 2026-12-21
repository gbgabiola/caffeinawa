import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

describe('Customer order history (database e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  const customerIds: string[] = [];
  let ownOrderIds: string[] = [];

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

    const suffix = randomUUID();
    const [customer, other] = await Promise.all(
      ['owner', 'other'].map((name) =>
        prisma.customer.create({
          data: {
            name: `Order History ${name}`,
            email: `order-history-${name}-${suffix}@example.com`,
          },
        }),
      ),
    );
    customerIds.push(customer.id, other.id);

    // Twelve orders one minute apart; index 0 is the oldest.
    const start = Date.UTC(2026, 10, 1, 2);
    for (let index = 0; index < 12; index += 1) {
      const order = await prisma.order.create({
        data: {
          customerId: customer.id,
          total: '150.00',
          createdAt: new Date(start + index * 60_000),
        },
      });
      ownOrderIds.push(order.id);
    }
    ownOrderIds = ownOrderIds.reverse();
    await prisma.order.create({
      data: { customerId: other.id, total: '99.00' },
    });

    token = await app.get(JwtService).signAsync({
      sub: customer.id,
      email: customer.email,
      role: 'CUSTOMER',
    });
  });

  afterAll(async () => {
    if (prisma && customerIds.length) {
      await prisma.order.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await prisma.customer.deleteMany({ where: { id: { in: customerIds } } });
    }
    await app?.close();
  });

  const get = (query = '') =>
    request(app.getHttpServer())
      .get(`/api/orders${query}`)
      .set('Authorization', `Bearer ${token}`);

  it('returns the first page without paging parameters', async () => {
    const response = await get().expect(200);

    expect(response.body.meta).toEqual({
      page: 1,
      pageSize: 10,
      total: 12,
      totalPages: 2,
    });
    expect(response.body.data.map((order: { id: string }) => order.id)).toEqual(
      ownOrderIds.slice(0, 10),
    );
  });

  it('returns the customer’s own orders a page at a time, newest first', async () => {
    const first = await get('?page=1&pageSize=10').expect(200);
    const second = await get('?page=2&pageSize=10').expect(200);

    expect(first.body.meta).toEqual({
      page: 1,
      pageSize: 10,
      total: 12,
      totalPages: 2,
    });
    expect(second.body.meta).toMatchObject({ page: 2, total: 12 });
    expect(
      [...first.body.data, ...second.body.data].map(
        (order: { id: string }) => order.id,
      ),
    ).toEqual(ownOrderIds);
  });

  it('uses the default page size when only a page is given', async () => {
    const response = await get('?page=1').expect(200);

    expect(response.body.data).toHaveLength(10);
    expect(response.body.meta.pageSize).toBe(10);
  });

  it.each(['?page=0', '?pageSize=0', '?pageSize=51', '?page=abc', '?search=x'])(
    'rejects invalid paging query %s',
    async (query) => {
      await get(query).expect(400);
    },
  );
});
