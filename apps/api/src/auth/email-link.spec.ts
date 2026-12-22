import { describe, expect, it } from 'vitest';

import { nextSend } from './email-link.js';

const now = new Date('2026-12-22T02:00:00.000Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('nextSend', () => {
  it('starts a window with the first email', () => {
    expect(nextSend(null, now)).toEqual({
      blocked: null,
      windowStartedAt: now,
      sendCount: 1,
    });
  });

  it.each([
    [59_999, 'cooldown'],
    [60_000, null],
  ])('allows another email %i ms later: %s', (elapsed, blocked) => {
    const previous = {
      requestedAt: ago(elapsed),
      windowStartedAt: ago(elapsed),
      sendCount: 1,
    };
    expect(nextSend(previous, now).blocked).toBe(blocked);
  });

  it('stops after five emails until an hour has passed', () => {
    const previous = { requestedAt: ago(120_000), sendCount: 5 };
    expect(
      nextSend({ ...previous, windowStartedAt: ago(3_599_999) }, now).blocked,
    ).toBe('limit');
    expect(
      nextSend({ ...previous, windowStartedAt: ago(3_600_000) }, now),
    ).toEqual({ blocked: null, windowStartedAt: now, sendCount: 1 });
  });
});
