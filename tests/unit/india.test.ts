import { describe, expect, it } from 'vitest';
import { isValidPincode, normalizeIndianMobile, stateCodeFor } from '@/lib/india';

describe('india helpers', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('normalises %s', (input, out) => expect(normalizeIndianMobile(input)).toBe(out));

  it.each(['12345', '5876543210', '98765432101', 'abc'])('rejects %s', (input) =>
    expect(normalizeIndianMobile(input)).toBeNull(),
  );

  it('pincodes and state codes', () => {
    expect(isValidPincode('313001')).toBe(true);
    expect(isValidPincode('013001')).toBe(false);
    expect(stateCodeFor('Rajasthan')).toBe('08');
    expect(stateCodeFor('gujarat')).toBe('24');
  });
});
