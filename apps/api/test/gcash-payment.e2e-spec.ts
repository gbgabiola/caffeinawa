import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import type { GcashSettings, StoreSettings } from '@prisma/client';
import { randomInt, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import {
  afterAll,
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
import { AuthThrottlerGuard } from '../src/auth/guards/auth-throttler.guard.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

const newReference = () =>
  Array.from({ length: 13 }, () => randomInt(10)).join('');

describe('GCash pickup orders (database e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customerId: string;
  let otherId: string;
  let coffeeId: string;
  let customerToken: string;
  let otherToken: string;
  let adminToken: string;
  let previousStore: StoreSettings | null;
  let previousGcash: GcashSettings | null;

  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideGuard(AuthThrottlerGuard)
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
    prisma = app.get(PrismaService);

    previousStore = await prisma.storeSettings.findUnique({
      where: { id: 'main' },
    });
    previousGcash = await prisma.gcashSettings.findUnique({
      where: { id: 'main' },
    });
    await prisma.storeSettings.upsert({
      where: { id: 'main' },
      create: { id: 'main', acceptingOrders: true },
      update: { acceptingOrders: true },
    });

    const suffix = randomUUID();
    const customer = await prisma.customer.create({
      data: { name: 'GCash owner', email: `gcash-owner-${suffix}@example.com` },
    });
    const other = await prisma.customer.create({
      data: { name: 'GCash other', email: `gcash-other-${suffix}@example.com` },
    });
    customerId = customer.id;
    otherId = other.id;
    coffeeId = (
      await prisma.coffee.create({
        data: {
          name: `GCash Latte ${suffix}`,
          description: 'Synthetic drink',
          category: 'coffee',
          price: '120.00',
          options: {
            price12oz: 120,
            price22oz: 150,
            temperatures: ['hot'],
            addOns: [],
          },
        },
      })
    ).id;

    const jwt = app.get(JwtService);
    const sign = (sub: string, email: string, role: string) =>
      jwt.signAsync({ sub, email, role });
    customerToken = await sign(customer.id, customer.email, 'CUSTOMER');
    otherToken = await sign(other.id, other.email, 'CUSTOMER');
    adminToken = await sign(
      randomUUID(),
      `gcash-admin-${suffix}@example.com`,
      'ADMIN',
    );
  });

  afterAll(async () => {
    // Without a drink, setup failed: an undefined id would match every row.
    if (prisma && coffeeId) {
      const customers = { in: [customerId, otherId] };
      await prisma.checkoutRequest.deleteMany({
        where: { customerId: customers },
      });
      await prisma.payment.deleteMany({
        where: { order: { customerId: customers } },
      });
      await prisma.order.deleteMany({ where: { customerId: customers } });
      await prisma.cart.deleteMany({ where: { customerId: customers } });
      await prisma.customer.deleteMany({ where: { id: customers } });
      await prisma.coffee.deleteMany({ where: { id: coffeeId } });
      await prisma.gcashSettings.deleteMany({ where: { id: 'main' } });
      if (previousGcash)
        await prisma.gcashSettings.create({ data: previousGcash });
      if (previousStore)
        await prisma.storeSettings.update({
          where: { id: 'main' },
          data: { acceptingOrders: previousStore.acceptingOrders },
        });
      else await prisma.storeSettings.deleteMany({ where: { id: 'main' } });
    }
    await app?.close();
  });

  beforeEach(async () => {
    const account = {
      enabled: true,
      accountName: 'JU*N D.',
      accountNumber: '+639170000000',
      qrImage: null,
    };
    await prisma.gcashSettings.upsert({
      where: { id: 'main' },
      create: { id: 'main', ...account },
      update: account,
    });
  });

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;

  async function checkout(body: Record<string, unknown> = {}) {
    const items = `/api/customers/${customerId}/cart/items`;
    const cart = await http()
      .post(items)
      .set('Authorization', bearer(customerToken))
      .send({
        coffeeId,
        quantity: 1,
        selection: { size: '12oz', temperature: 'hot', addOnIds: [] },
      })
      .expect(201);
    return http()
      .post(`/api/customers/${customerId}/cart/checkout`)
      .set('Authorization', bearer(customerToken))
      .send({
        idempotencyKey: randomUUID(),
        cartRevision: cart.body.revision,
        paymentProvider: 'gcash',
        contactPhone: '0917 123 4567',
        ...body,
      });
  }

  async function placeOrder() {
    const response = await checkout();
    expect(response.status).toBe(201);
    const orderId = response.body.id as string;
    const payment = await prisma.payment.findFirstOrThrow({
      where: { orderId },
    });
    return { orderId, paymentId: payment.id };
  }

  const details = (orderId: string, token = customerToken) =>
    http()
      .get(`/api/orders/${orderId}/gcash-payment`)
      .set('Authorization', bearer(token));
  const submit = (orderId: string, reference: string, token = customerToken) =>
    http()
      .post(`/api/orders/${orderId}/gcash-payment/reference`)
      .set('Authorization', bearer(token))
      .send({ reference });
  const review = (
    paymentId: string,
    action: 'confirm' | 'reject',
    reference: string,
    token = adminToken,
  ) =>
    http()
      .patch(`/api/admin/payments/${paymentId}/gcash/${action}`)
      .set('Authorization', bearer(token))
      .send({ reference });
  const order = (orderId: string) =>
    http()
      .get(`/api/orders/${orderId}`)
      .set('Authorization', bearer(customerToken));

  it('takes an order from checkout to confirmed', async () => {
    const placed = await checkout({ note: '  Less ice, please  ' });
    expect(placed.status).toBe(201);
    expect(placed.body).toMatchObject({
      status: 'pending',
      contactPhone: '+639171234567',
      note: 'Less ice, please',
    });
    const orderId = placed.body.id as string;

    const unpaid = await details(orderId).expect(200);
    expect(unpaid.headers['cache-control']).toBe('no-store');
    expect(unpaid.body).toMatchObject({
      state: 'awaiting_payment',
      amount: 120,
      account: { name: 'JU*N D.', number: '+639170000000', qrImage: null },
    });
    const wait = Date.parse(unpaid.body.expiresAt) - Date.now();
    expect(wait).toBeGreaterThan(29 * 60_000);
    expect(wait).toBeLessThanOrEqual(30 * 60_000);

    const reference = newReference();
    const spaced = `${reference.slice(0, 4)} ${reference.slice(4, 7)} ${reference.slice(7)}`;
    const checking = await submit(orderId, spaced).expect(200);
    expect(checking.body).toMatchObject({ state: 'checking', reference });
    // The account is no longer needed, so it is no longer shared.
    expect(checking.body).not.toHaveProperty('account');
    expect(checking.body).not.toHaveProperty('expiresAt');

    const list = await http()
      .get('/api/admin/payments?gcashToCheck=true')
      .set('Authorization', bearer(adminToken))
      .expect(200);
    const listed = list.body.data.find(
      (payment: { orderId: string }) => payment.orderId === orderId,
    );
    expect(listed).toMatchObject({
      provider: 'gcash',
      status: 'pending',
      gcash: { state: 'checking', reference },
    });

    const confirmed = await review(listed.id, 'confirm', reference).expect(200);
    expect(confirmed.body).toMatchObject({
      status: 'paid',
      gcash: { state: 'paid', reference },
    });
    await review(listed.id, 'confirm', reference).expect(200);
    expect((await order(orderId).expect(200)).body).toMatchObject({
      status: 'confirmed',
      payment: { provider: 'gcash', gcashState: 'paid' },
    });
  });

  it.each([
    ['a missing number', undefined],
    ['a landline', '(045) 123 4567'],
  ])('rejects a GCash checkout with %s', async (_label, contactPhone) => {
    expect((await checkout({ contactPhone })).status).toBe(400);
  });

  it('still accepts cash checkouts without pickup details', async () => {
    const response = await checkout({
      paymentProvider: 'cash',
      contactPhone: undefined,
    });
    expect(response.status).toBe(201);
    expect(response.body).not.toHaveProperty('contactPhone');
  });

  it('creates nothing when GCash is turned off', async () => {
    await prisma.gcashSettings.update({
      where: { id: 'main' },
      data: { enabled: false },
    });
    const before = await prisma.order.count({ where: { customerId } });
    expect((await checkout()).status).toBe(409);
    expect(await prisma.order.count({ where: { customerId } })).toBe(before);
    const store = await http().get('/api/store/ordering').expect(200);
    expect(store.body.paymentMethods).not.toContain('gcash');
  });

  it('offers GCash publicly without revealing the account', async () => {
    const store = await http().get('/api/store/ordering').expect(200);
    expect(store.body.paymentMethods).toContain('gcash');
    expect(JSON.stringify(store.body)).not.toContain('9170000000');
  });

  it('keeps payments private to their owner and reviews to admins', async () => {
    const { orderId, paymentId } = await placeOrder();
    const reference = newReference();
    await details(orderId, otherToken).expect(404);
    await submit(orderId, reference, otherToken).expect(404);
    await review(paymentId, 'confirm', reference, customerToken).expect(403);
    await review(paymentId, 'reject', reference, customerToken).expect(403);
    await http()
      .get('/api/admin/store/gcash')
      .set('Authorization', bearer(customerToken))
      .expect(403);
    expect((await details(orderId)).body.state).toBe('awaiting_payment');
  });

  describe('store alerts', () => {
    function mockEmail() {
      vi.stubEnv('ORDER_ALERT_EMAIL', 'store@example.test');
      vi.stubEnv('WEB_URL', 'http://localhost:3000');
      const email = app.get(BrevoEmailService);
      vi.spyOn(email, 'available').mockReturnValue(true);
      return vi.spyOn(email, 'sendStoreAlert').mockResolvedValue(undefined);
    }
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    it('sends one alert per order and per reference number', async () => {
      const send = mockEmail();
      const subjects = () => send.mock.calls.map(([, { subject }]) => subject);

      const request = { idempotencyKey: randomUUID() };
      const placed = await checkout(request);
      expect(placed.status).toBe(201);
      const orderId = placed.body.id as string;
      const { cartRevision } = await prisma.checkoutRequest.findFirstOrThrow({
        where: { orderId },
      });
      // Repeating a request whose answer was lost returns the same order.
      await http()
        .post(`/api/customers/${customerId}/cart/checkout`)
        .set('Authorization', bearer(customerToken))
        .send({
          ...request,
          cartRevision,
          paymentProvider: 'gcash',
          contactPhone: '0917 123 4567',
        })
        .expect(200);
      expect(subjects()).toEqual([
        `New order ${orderId.slice(0, 8).toUpperCase()}: ₱120.00`,
      ]);

      const reference = newReference();
      await submit(orderId, 'invalid!').expect(400);
      await submit(orderId, reference).expect(200);
      await submit(orderId, reference).expect(200);
      await submit(orderId, newReference()).expect(409);
      expect(subjects()).toHaveLength(2);
      expect(send.mock.lastCall![1].text).toContain(reference);
    });

    it('sends nothing for a refused order', async () => {
      const send = mockEmail();
      expect((await checkout({ contactPhone: undefined })).status).toBe(400);
      expect(send).not.toHaveBeenCalled();
    });

    it('takes orders and payments while email is failing', async () => {
      mockEmail().mockRejectedValue(new Error('Brevo is down'));
      const { orderId } = await placeOrder();
      await submit(orderId, newReference()).expect(200);
    });
  });

  it('never accepts one transfer for two orders', async () => {
    const first = await placeOrder();
    const second = await placeOrder();
    const reference = newReference();
    await submit(first.orderId, reference).expect(200);
    await submit(second.orderId, reference).expect(409);
    await review(second.paymentId, 'confirm', reference).expect(409);
    expect((await order(second.orderId)).body.status).toBe('pending');

    const third = await placeOrder();
    const contested = newReference();
    const racing = await Promise.all([
      submit(second.orderId, contested),
      submit(third.orderId, contested),
    ]);
    expect(racing.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
  });

  it('keeps a sent number fixed until the store has checked it', async () => {
    const { orderId, paymentId } = await placeOrder();
    const sent = newReference();
    await submit(orderId, sent).expect(200);
    await submit(orderId, sent).expect(200);
    await submit(orderId, newReference()).expect(409);
    await review(paymentId, 'confirm', newReference()).expect(409);

    await review(paymentId, 'reject', sent).expect(200);
    const rejected = await details(orderId).expect(200);
    expect(rejected.body.state).toBe('not_found');
    expect(rejected.body).toHaveProperty('account');
    expect(rejected.body).not.toHaveProperty('expiresAt');
    // A second admin still looking at the old number cannot approve it.
    await review(paymentId, 'reject', sent).expect(409);

    const corrected = newReference();
    await submit(orderId, corrected).expect(200);
    await review(paymentId, 'confirm', sent).expect(409);
    await review(paymentId, 'confirm', corrected).expect(200);
  });

  it('lets the store record a payment the customer did not report', async () => {
    const { orderId, paymentId } = await placeOrder();
    await review(paymentId, 'confirm', newReference()).expect(200);
    expect((await order(orderId)).body.status).toBe('confirmed');
  });

  it('cancels only unpaid orders after the time limit', async () => {
    const past = new Date(Date.now() - 1_000);
    const unpaid = await placeOrder();
    const reported = await placeOrder();
    const waiting = await placeOrder();
    await submit(reported.orderId, newReference()).expect(200);
    await prisma.payment.update({
      where: { id: unpaid.paymentId },
      data: { gcashExpiresAt: past },
    });

    expect((await order(unpaid.orderId)).body).toMatchObject({
      status: 'cancelled',
      payment: { provider: 'gcash', gcashState: 'closed' },
    });
    expect((await order(reported.orderId)).body.status).toBe('pending');
    expect((await order(waiting.orderId)).body.status).toBe('pending');
    const closed = await details(unpaid.orderId).expect(200);
    expect(closed.body.state).toBe('closed');
    expect(closed.body).not.toHaveProperty('account');
    await submit(unpaid.orderId, newReference()).expect(409);
    await review(unpaid.paymentId, 'confirm', newReference()).expect(409);
  });

  it('does not record a payment for an order the store cancelled', async () => {
    const { orderId, paymentId } = await placeOrder();
    const reference = newReference();
    await submit(orderId, reference).expect(200);
    await http()
      .patch(`/api/admin/orders/${orderId}`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'cancelled' })
      .expect(200);
    await review(paymentId, 'confirm', reference).expect(409);
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(payment.status).toBe('PENDING');
    expect(payment.paidAt).toBeNull();
  });

  it('refuses GCash reviews of cash payments, and the reverse', async () => {
    const cash = await checkout({ paymentProvider: 'cash' });
    const cashPayment = await prisma.payment.findFirstOrThrow({
      where: { orderId: cash.body.id },
    });
    await review(cashPayment.id, 'confirm', newReference()).expect(400);
    await details(cash.body.id).expect(404);
    const { paymentId } = await placeOrder();
    await http()
      .patch(`/api/admin/payments/${paymentId}/mark-paid`)
      .set('Authorization', bearer(adminToken))
      .expect(400);
  });

  describe('account settings', () => {
    const settings = () =>
      http()
        .patch('/api/admin/store/gcash')
        .set('Authorization', bearer(adminToken));
    const qr = '/api/admin/store/gcash/qr';

    it('saves the account and a QR code, then swaps to the QR code alone', async () => {
      const saved = await settings()
        .send({
          enabled: true,
          accountName: ' JU*N D. ',
          accountNumber: '0917 000 0001',
        })
        .expect(200);
      expect(saved.body).toMatchObject({
        accountName: 'JU*N D.',
        accountNumber: '+639170000001',
        qrImage: null,
      });

      const image = await sharp({
        create: { width: 40, height: 40, channels: 3, background: '#0057e4' },
      })
        .jpeg()
        .toBuffer();
      const uploaded = await http()
        .put(qr)
        .set('Authorization', bearer(adminToken))
        .set('Content-Type', 'image/jpeg')
        .send(image)
        .expect(200);
      expect(uploaded.body.qrImage).toMatch(/^data:image\/png;base64,/);

      await settings()
        .send({
          enabled: true,
          accountName: 'Caffeinawa',
          accountNumber: '',
        })
        .expect(200);
      const { orderId } = await placeOrder();
      expect((await details(orderId)).body.account).toEqual({
        name: 'Caffeinawa',
        number: '',
        qrImage: uploaded.body.qrImage,
      });
      // The QR code is now the only way to pay, so it cannot be removed.
      await http()
        .delete(qr)
        .set('Authorization', bearer(adminToken))
        .expect(400);
    });

    it('does not offer GCash without a complete account', async () => {
      await settings()
        .send({ enabled: true, accountName: 'JU*N D.', accountNumber: '' })
        .expect(400);
      await settings()
        .send({ enabled: true, accountName: '', accountNumber: '09170000000' })
        .expect(400);
      const current = await http()
        .get('/api/admin/store/gcash')
        .set('Authorization', bearer(adminToken))
        .expect(200);
      expect(current.body).toMatchObject({
        enabled: true,
        accountNumber: '+639170000000',
      });
    });

    it('rejects a file that is not an image', async () => {
      await http()
        .put(qr)
        .set('Authorization', bearer(adminToken))
        .set('Content-Type', 'image/png')
        .send(Buffer.from('not an image'))
        .expect(400);
    });
  });
});
