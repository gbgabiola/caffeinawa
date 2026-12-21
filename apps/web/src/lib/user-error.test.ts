import { describe, expect, it } from 'vitest';

import { CONNECTION_ERROR_MESSAGE, userErrorMessage } from './user-error';

describe('userErrorMessage', () => {
  it('replaces a failed network request with connection guidance', () => {
    expect(
      userErrorMessage(new TypeError('Failed to fetch'), 'Fallback.'),
    ).toBe(CONNECTION_ERROR_MESSAGE);
  });

  it('keeps messages written for customers', () => {
    expect(
      userErrorMessage(new Error('Your session has expired.'), 'Fallback.'),
    ).toBe('Your session has expired.');
  });

  it('uses the fallback for errors without a message', () => {
    expect(userErrorMessage(new Error(''), 'Fallback.')).toBe('Fallback.');
    expect(userErrorMessage('unexpected', 'Fallback.')).toBe('Fallback.');
  });
});
