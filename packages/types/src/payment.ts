export type PaymentProvider = 'cash' | 'paymongo' | 'gcash';

export type PaymentStatus =
  'pending' | 'paid' | 'failed' | 'expired' | 'cancelled';

/**
 * `checking`: the customer sent a reference number and the store has yet to
 * match it. `not_found`: the store could not, so another can be sent.
 */
export type GcashPaymentState =
  'awaiting_payment' | 'checking' | 'not_found' | 'paid' | 'closed';

export interface GcashPaymentSummary {
  state: GcashPaymentState;
  reference?: string;
  submittedAt?: string;
}

export interface GcashAccount {
  name: string;
  /** Empty when the account is shared only as a QR code. */
  number: string;
  /** Data URL of the QR code, or null when only the number is shared. */
  qrImage: string | null;
}

/** What the customer who placed the order sees. */
export interface GcashPaymentDetails extends GcashPaymentSummary {
  amount: number;
  /** When an unpaid order is cancelled automatically. */
  expiresAt?: string;
  /** Present only while the customer still has to pay. */
  account?: GcashAccount;
}

export interface GcashSettings {
  enabled: boolean;
  accountName: string;
  accountNumber: string;
  qrImage: string | null;
  updatedAt: string | null;
}

export type GcashSettingsInput = Pick<
  GcashSettings,
  'enabled' | 'accountName' | 'accountNumber'
>;

export interface Payment {
  id: string;
  orderId: string;
  provider: PaymentProvider;
  checkoutSessionId?: string;
  paymentIntentId?: string;
  providerEventId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  paidAt?: string;
  gcash?: GcashPaymentSummary;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentCheckoutStatus {
  canResume: boolean;
  message: string;
}

export type PaymentResumeResult =
  | { status: 'ready'; checkoutUrl: string }
  | { status: 'awaiting_confirmation' | 'unavailable'; message: string };

/** Philippine mobile number, as stored: +63 followed by ten digits. */
export const PHILIPPINE_MOBILE = /^\+639\d{9}$/;

/** Accepts 09…, 639…, +639… and 9… with spaces, dashes or parentheses. */
export function normalizePhilippineMobile(value: string): string {
  const compact = value.replace(/[\s()-]/g, '');
  return compact.replace(/^(?:\+?63|0)?(?=9\d{9}$)/, '+63');
}

/** GCash uses 13 digits; transfers from other banks and wallets vary. */
export const GCASH_REFERENCE = /^[A-Z0-9]{6,30}$/;

export function normalizeGcashReference(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export const ORDER_NOTE_MAX_LENGTH = 300;
