import { Injectable, Logger } from '@nestjs/common';

import { BrevoEmailService } from '../auth/brevo-email.service.js';

import type { Order, OrderItem, PaymentProvider } from '@caffeinawa/types';

/** Leaves part of Brevo's 300 free emails a day for account emails. */
export const DAILY_ALERT_LIMIT = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

interface Alert {
  subject: string;
  paragraphs: string[];
}

const PAYMENT_NOTES: Record<PaymentProvider, string> = {
  cash: 'Payment: cash, not paid yet.',
  gcash:
    'Payment: GCash, not paid yet. You will get another email when the customer sends a reference number. Wait until you have confirmed the payment before preparing this order.',
  paymongo:
    'Payment: online, not paid yet. Check the payment before preparing this order.',
};

const peso = (amount: number) =>
  `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Matches the short reference shown to customers and admins.
const reference = (orderId: string) => orderId.slice(0, 8).toUpperCase();

const adminLink = (path: string) => new URL(path, process.env.WEB_URL).href;

function describeItem({ quantity, drink }: OrderItem): string {
  if (!drink) return `${quantity} × drink`;
  const details = [
    drink.name,
    drink.size.replace('oz', ' oz'),
    drink.temperature,
    ...drink.addOns.map((addOn) => addOn.name),
  ];
  return `${quantity} × ${details.join(', ')}`;
}

/**
 * Emails the store about work waiting in the admin. Alerts are a convenience:
 * they are sent in the background and never delay or fail an order. They leave
 * out customer details, which stay in the admin.
 */
@Injectable()
export class StoreAlertService {
  private readonly logger = new Logger(StoreAlertService.name);
  private windowStartedAt = 0;
  private sent = 0;

  constructor(private readonly email: BrevoEmailService) {}

  orderPlaced(order: Order, provider: PaymentProvider): void {
    this.sendInBackground(() => ({
      subject: `New order ${reference(order.id)}: ${peso(order.total)}`,
      paragraphs: [
        order.items.map(describeItem).join('\n'),
        `Total: ${peso(order.total)}`,
        PAYMENT_NOTES[provider],
        ...(order.note
          ? ['The customer left a note. Read it in the admin.']
          : []),
        `Open orders:\n${adminLink('/admin/orders/')}`,
      ],
    }));
  }

  gcashReferenceSent(
    orderId: string,
    amount: number,
    gcashReference: string,
  ): void {
    this.sendInBackground(() => ({
      subject: `GCash payment to check: ${peso(amount)} for order ${reference(orderId)}`,
      paragraphs: [
        'A customer says they have paid. Find the payment in your GCash app first: the amount and reference number must both match.',
        `Amount: ${peso(amount)}\nReference number: ${gcashReference}`,
        `Check payments:\n${adminLink('/admin/payments/')}`,
      ],
    }));
  }

  private sendInBackground(compose: () => Alert): void {
    // The email service logs failed deliveries.
    void this.send(compose).catch(() => undefined);
  }

  private async send(compose: () => Alert): Promise<void> {
    const to = process.env.ORDER_ALERT_EMAIL?.trim();
    if (!to || !this.email.available()) return;

    const now = Date.now();
    if (now - this.windowStartedAt >= DAY_MS) {
      this.windowStartedAt = now;
      this.sent = 0;
    }
    if (this.sent >= DAILY_ALERT_LIMIT) return;
    this.sent += 1;

    const { subject, paragraphs } = compose();
    if (this.sent === DAILY_ALERT_LIMIT) {
      this.logger.warn({ event: 'store_alert_limit_reached' });
      paragraphs.push(
        'This is the last alert for now, because the daily limit was reached. Keep the admin open to see new orders.',
      );
    }
    await this.email.sendStoreAlert(to, {
      subject,
      text: paragraphs.join('\n\n'),
    });
  }
}
