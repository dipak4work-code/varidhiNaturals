import { describe, expect, it } from 'vitest';
import { canTransition, confirmationBlocker, ORDER_STATUSES, ORDER_TRANSITIONS } from '@/server/rules/order-status';
import { financialYear, formatInvoiceNumber, formatOrderNumber, istYear } from '@/server/rules/numbering';

describe('order status machine', () => {
  it('happy path is allowed', () => {
    const path = ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i]!, path[i + 1]!)).toBe(true);
  });

  it('cannot skip or go backwards', () => {
    expect(canTransition('PLACED', 'SHIPPED')).toBe(false);
    expect(canTransition('DELIVERED', 'PLACED')).toBe(false);
    expect(canTransition('SHIPPED', 'CANCELLED')).toBe(false);
    expect(ORDER_TRANSITIONS.REFUNDED).toEqual([]);
  });

  it('every status has an entry', () => {
    for (const s of ORDER_STATUSES) expect(ORDER_TRANSITIONS[s]).toBeDefined();
  });

  it('COD orders need WhatsApp confirmation', () => {
    expect(confirmationBlocker({ paymentMethod: 'COD', codConfirmedAt: null })).toBe('COD_NOT_CONFIRMED');
    expect(confirmationBlocker({ paymentMethod: 'COD', codConfirmedAt: new Date() })).toBeNull();
    expect(confirmationBlocker({ paymentMethod: 'UPI', codConfirmedAt: null })).toBeNull();
  });
});

describe('numbering', () => {
  it('order numbers', () => expect(formatOrderNumber(2026, 123)).toBe('VN-2026-000123'));

  it('financial year boundaries in IST', () => {
    expect(financialYear(new Date('2026-03-31T18:29:00Z'))).toBe('2025-26'); // 23:59 IST 31 Mar
    expect(financialYear(new Date('2026-03-31T18:30:00Z'))).toBe('2026-27'); // 00:00 IST 1 Apr
    expect(financialYear(new Date('2027-01-15T00:00:00Z'))).toBe('2026-27');
    expect(financialYear(new Date('2099-06-01T00:00:00Z'))).toBe('2099-00');
  });

  it('IST calendar year', () => {
    expect(istYear(new Date('2026-12-31T19:00:00Z'))).toBe(2027);
  });

  it('invoice numbers', () => expect(formatInvoiceNumber('2026-27', 1)).toBe('VN/2026-27/00001'));
});
