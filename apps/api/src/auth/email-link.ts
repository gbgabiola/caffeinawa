import { createHash, randomBytes } from 'node:crypto';

const RESEND_COOLDOWN_MS = 60_000;
const SEND_WINDOW_MS = 3_600_000;
const MAX_SENDS_PER_WINDOW = 5;
const LINK_LIFETIME_MS = 1_800_000;

export const digestToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export const createToken = () => randomBytes(32).toString('hex');

export const linkExpiry = (now: Date) =>
  new Date(now.getTime() + LINK_LIFETIME_MS);

interface PreviousSend {
  requestedAt: Date;
  windowStartedAt: Date;
  sendCount: number;
}

// Emailed links share one limit per account: one a minute and five an hour.
export function nextSend(
  previous: PreviousSend | null,
  now: Date,
):
  | { blocked: 'cooldown' | 'limit' }
  | { blocked: null; windowStartedAt: Date; sendCount: number } {
  if (
    previous &&
    now.getTime() - previous.requestedAt.getTime() < RESEND_COOLDOWN_MS
  )
    return { blocked: 'cooldown' };
  if (
    !previous ||
    now.getTime() - previous.windowStartedAt.getTime() >= SEND_WINDOW_MS
  )
    return { blocked: null, windowStartedAt: now, sendCount: 1 };
  if (previous.sendCount >= MAX_SENDS_PER_WINDOW) return { blocked: 'limit' };
  return {
    blocked: null,
    windowStartedAt: previous.windowStartedAt,
    sendCount: previous.sendCount + 1,
  };
}
