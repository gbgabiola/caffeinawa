import {
  GCASH_REFERENCE,
  normalizeGcashReference,
  normalizePhilippineMobile,
  PHILIPPINE_MOBILE,
} from '@caffeinawa/types';
import { describe, expect, it } from 'vitest';

import { formatPhilippineMobile } from './phone';

describe('Philippine mobile numbers', () => {
  it.each([
    '0917 123 4567',
    '09171234567',
    '+63 917 123 4567',
    '639171234567',
    '917-123-4567',
    '(0917) 123-4567',
  ])('stores %s in one format', (value) => {
    const stored = normalizePhilippineMobile(value);
    expect(stored).toBe('+639171234567');
    expect(stored).toMatch(PHILIPPINE_MOBILE);
    expect(formatPhilippineMobile(stored)).toBe('0917 123 4567');
  });

  it.each(['', '12345', '0451234567', '091712345678', '+15551234567', 'abc'])(
    'does not accept %s',
    (value) => {
      expect(normalizePhilippineMobile(value)).not.toMatch(PHILIPPINE_MOBILE);
    },
  );
});

describe('GCash reference numbers', () => {
  it('ignores spaces, dashes and capitals', () => {
    expect(normalizeGcashReference(' 1234 567-890123 ')).toBe('1234567890123');
    expect(normalizeGcashReference('ab12cd')).toBe('AB12CD');
  });

  it.each(['', '12345', '1234567890123!', '1'.repeat(31)])(
    'does not accept %s',
    (value) => {
      expect(normalizeGcashReference(value)).not.toMatch(GCASH_REFERENCE);
    },
  );
});
