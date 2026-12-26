import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BrevoEmailService } from '../auth/brevo-email.service.js';
import { DAILY_ALERT_LIMIT, StoreAlertService } from './store-alert.service.js';

import type { Order } from '@caffeinawa/types';

const order: Order = {
  id: '0089a64f-0000-4000-8000-000000000001',
  customerId: 'customer-1',
  status: 'pending',
  total: 1240,
  createdAt: '2026-12-25T00:00:00.000Z',
  contactPhone: '+639170000000',
  note: 'Visit https://phishing.example now',
  items: [
    {
      coffeeId: 'coffee-1',
      quantity: 2,
      unitPrice: 620,
      drink: {
        name: 'Latte',
        size: '12oz',
        temperature: 'hot',
        addOns: [{ id: 'oat', name: 'Oat milk', price: 20 }],
      },
    },
  ],
};

describe('StoreAlertService', () => {
  const sendStoreAlert = vi.fn<BrevoEmailService['sendStoreAlert']>();
  const available = vi.fn<() => boolean>();
  let service: StoreAlertService;

  beforeEach(() => {
    vi.stubEnv('ORDER_ALERT_EMAIL', 'store@example.test');
    vi.stubEnv('WEB_URL', 'https://caffeinawa.pages.dev');
    sendStoreAlert.mockReset().mockResolvedValue(undefined);
    available.mockReset().mockReturnValue(true);
    service = new StoreAlertService({
      available,
      sendStoreAlert,
    } as unknown as BrevoEmailService);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('describes a new order without customer details', () => {
    service.orderPlaced(order, 'gcash');
    const [to, { subject, text }] = sendStoreAlert.mock.calls[0]!;
    expect(to).toBe('store@example.test');
    expect(subject).toBe('New order 0089A64F: ₱1,240.00');
    expect(text).toContain('2 × Latte, 12 oz, hot, Oat milk');
    expect(text).toContain('Payment: GCash, not paid yet.');
    expect(text).toContain('The customer left a note.');
    expect(text).toContain('https://caffeinawa.pages.dev/admin/orders/');
    expect(text).not.toContain('phishing');
    expect(text).not.toContain('+639170000000');
  });

  it('gives the amount and reference number of a GCash payment to check', () => {
    service.gcashReferenceSent(order.id, 240, '1234567890123');
    const [, { subject, text }] = sendStoreAlert.mock.calls[0]!;
    expect(subject).toBe('GCash payment to check: ₱240.00 for order 0089A64F');
    expect(text).toContain('Amount: ₱240.00\nReference number: 1234567890123');
    expect(text).toContain('https://caffeinawa.pages.dev/admin/payments/');
  });

  it('sends nothing without an address or email settings', () => {
    vi.stubEnv('ORDER_ALERT_EMAIL', ' ');
    service.orderPlaced(order, 'cash');
    vi.stubEnv('ORDER_ALERT_EMAIL', 'store@example.test');
    available.mockReturnValue(false);
    service.orderPlaced(order, 'cash');
    expect(sendStoreAlert).not.toHaveBeenCalled();
  });

  it('never throws when an alert cannot be written or delivered', async () => {
    sendStoreAlert.mockRejectedValue(new Error('unavailable'));
    expect(() => service.orderPlaced(order, 'cash')).not.toThrow();
    vi.stubEnv('WEB_URL', '');
    expect(() => service.orderPlaced(order, 'cash')).not.toThrow();
    // An unhandled rejection here would fail the run.
    await new Promise((resolve) => setImmediate(resolve));
    expect(sendStoreAlert).toHaveBeenCalledOnce();
  });

  it('stops at the daily limit, says so, and resumes the next day', () => {
    vi.useFakeTimers({ now: new Date('2026-12-25T00:00:00.000Z') });
    for (let i = 0; i < DAILY_ALERT_LIMIT + 5; i++)
      service.orderPlaced(order, 'cash');
    expect(sendStoreAlert).toHaveBeenCalledTimes(DAILY_ALERT_LIMIT);
    expect(sendStoreAlert.mock.lastCall![1].text).toContain('last alert');
    expect(sendStoreAlert.mock.calls.at(-2)![1].text).not.toContain(
      'last alert',
    );
    vi.setSystemTime(new Date('2026-12-26T00:00:00.000Z'));
    service.orderPlaced(order, 'cash');
    expect(sendStoreAlert).toHaveBeenCalledTimes(DAILY_ALERT_LIMIT + 1);
  });
});
