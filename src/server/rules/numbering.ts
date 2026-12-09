/** Order number: VN-<calendar year>-<6-digit global sequence>, e.g. VN-2026-000123. */
export const formatOrderNumber = (year: number, seq: number): string =>
  `VN-${year}-${String(seq).padStart(6, '0')}`;

/** Indian financial year (April–March) in IST for a given instant, e.g. "2026-27". */
export function financialYear(at: Date): string {
  const ist = new Date(at.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Invoice number: VN/<FY>/<5-digit sequence reset each FY>, e.g. VN/2026-27/00001. */
export const formatInvoiceNumber = (fy: string, seq: number): string => `VN/${fy}/${String(seq).padStart(5, '0')}`;

/** Calendar year in IST (orders placed at 00:30 IST on 1 Jan belong to the new year). */
export const istYear = (at: Date): number => new Date(at.getTime() + 330 * 60_000).getUTCFullYear();
