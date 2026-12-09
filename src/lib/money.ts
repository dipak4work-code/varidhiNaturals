/** Money is always integer paise. These helpers are safe on client and server. */

export const rupeesToPaise = (rupees: number): number => Math.round(rupees * 100);

/** Integer division rounded half-up (non-negative inputs). */
export function divRound(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new Error('denominator must be positive');
  if (numerator < 0) return -divRound(-numerator, denominator);
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const fractional = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 18500 → "₹185", 18550 → "₹185.50", 123456700 → "₹12,34,567" (Indian grouping). */
export function formatPaise(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return sign + '₹' + (abs % 100 === 0 ? whole.format(abs / 100) : fractional.format(abs / 100));
}

/** Price per 100 g, e.g. 18500 paise for 1000 g → 1850 paise. */
export function pricePer100g(pricePaise: number, weightGrams: number): number {
  return divRound(pricePaise * 100, weightGrams);
}

/** Whole-percent saving vs MRP, rounded down so we never overstate a discount. */
export function discountPercent(mrpPaise: number, pricePaise: number): number {
  if (mrpPaise <= 0 || pricePaise >= mrpPaise) return 0;
  return Math.floor(((mrpPaise - pricePaise) * 100) / mrpPaise);
}

/**
 * Split `total` across `weights` proportionally using the largest-remainder method,
 * so the parts are integers and always sum exactly to `total`.
 */
export function allocate(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const out = weights.map(() => 0);
    out[0] = total;
    return out;
  }
  const raw = weights.map((w) => (total * w) / sum);
  const parts = raw.map(Math.floor);
  let remainder = total - parts.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    parts[order[k]!.i]! += 1;
  }
  return parts;
}

/** Always two decimals, Indian grouping, no symbol: 123450 → "1,234.50". For invoices/tables. */
export const formatAmount = (paise: number): string => (paise < 0 ? '-' : '') + fractional.format(Math.abs(paise) / 100);

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(r < 20 ? ONES[r]! : `${TENS[Math.floor(r / 10)]}${r % 10 ? ' ' + ONES[r % 10] : ''}`);
  return parts.join(' ');
}

function integerInWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1_00_00_000);
  const lakh = Math.floor((n % 1_00_00_000) / 1_00_000);
  const thousand = Math.floor((n % 1_00_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${integerInWords(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

/** Invoice "amount in words", Indian system: 123450 → "Rupees One Thousand Two Hundred Thirty Four and Fifty Paise Only". */
export function amountInWords(paise: number): string {
  if (!Number.isInteger(paise) || paise < 0) throw new Error('amountInWords expects non-negative integer paise');
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  return `Rupees ${integerInWords(rupees)}${p ? ` and ${below1000(p)} Paise` : ''} Only`;
}
