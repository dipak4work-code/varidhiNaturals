import { describe, expect, it } from 'vitest';
import { allocate, discountPercent, divRound, formatPaise, pricePer100g } from '@/lib/money';

describe('money', () => {
  it('divRound rounds half up', () => {
    expect(divRound(5, 2)).toBe(3);
    expect(divRound(4, 2)).toBe(2);
    expect(divRound(7, 3)).toBe(2);
  });

  it('formats paise in Indian style', () => {
    expect(formatPaise(18500)).toBe('₹185');
    expect(formatPaise(18550)).toBe('₹185.50');
    expect(formatPaise(123456700)).toBe('₹12,34,567');
  });

  it('price per 100 g', () => {
    expect(pricePer100g(18500, 1000)).toBe(1850);
    expect(pricePer100g(9500, 500)).toBe(1900);
  });

  it('discount percent never overstates', () => {
    expect(discountPercent(19900, 18500)).toBe(7); // 7.03%
    expect(discountPercent(13000, 11900)).toBe(8); // 8.46%
    expect(discountPercent(100, 100)).toBe(0);
  });

  it('allocate always sums to total', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(78900, [16900, 18500, 18500, 17500, 11900]).reduce((a, b) => a + b)).toBe(78900);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    expect(allocate(10, [0, 0])).toEqual([10, 0]);
  });
});

describe('amountInWords / formatAmount', () => {
  it('uses the Indian system (lakh, crore) and paise', async () => {
    const { amountInWords, formatAmount } = await import('@/lib/money');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
    expect(amountInWords(18500)).toBe('Rupees One Hundred Eighty Five Only');
    expect(amountInWords(123450)).toBe('Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only');
    expect(amountInWords(1_23_45_678_00)).toBe('Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only');
    expect(amountInWords(1_00_000_05)).toBe('Rupees One Lakh and Five Paise Only');
    expect(formatAmount(123456700)).toBe('12,34,567.00');
  });
});
