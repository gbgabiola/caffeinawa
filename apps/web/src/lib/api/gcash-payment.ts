import type { GcashPaymentDetails, GcashPaymentState } from '@caffeinawa/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

const STATES: readonly GcashPaymentState[] = [
  'awaiting_payment',
  'checking',
  'not_found',
  'paid',
  'closed',
];

async function request(
  accessToken: string,
  orderId: string,
  options: { reference?: string; signal?: AbortSignal },
): Promise<GcashPaymentDetails> {
  const { reference, signal } = options;
  const response = await fetch(
    `${API_URL}/orders/${encodeURIComponent(orderId)}/gcash-payment${reference === undefined ? '' : '/reference'}`,
    {
      method: reference === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(reference !== undefined && { 'Content-Type': 'application/json' }),
      },
      ...(reference !== undefined && { body: JSON.stringify({ reference }) }),
      cache: 'no-store',
      signal,
    },
  );
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401)
      throw new Error('Your session has expired. Sign in again to continue.');
    if (response.status === 429)
      throw new Error('Please wait a minute before trying again.');
    // These explain what is wrong with the number that was sent.
    if (response.status === 400 || response.status === 409) {
      const message = (body as { message?: unknown } | null)?.message;
      const text = Array.isArray(message) ? message[0] : message;
      if (typeof text === 'string') throw new Error(text);
    }
    throw new Error(
      'We couldn’t load your GCash payment. Please try again before paying.',
    );
  }
  const details = body as GcashPaymentDetails | null;
  if (
    !details ||
    !STATES.includes(details.state) ||
    typeof details.amount !== 'number'
  )
    throw new Error('Unable to verify your GCash payment.');
  return details;
}

export function getGcashPayment(
  accessToken: string,
  orderId: string,
  signal?: AbortSignal,
): Promise<GcashPaymentDetails> {
  return request(accessToken, orderId, { signal });
}

export function submitGcashReference(
  accessToken: string,
  orderId: string,
  reference: string,
): Promise<GcashPaymentDetails> {
  return request(accessToken, orderId, { reference });
}
