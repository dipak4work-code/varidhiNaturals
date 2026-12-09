import { divRound } from '@/lib/money';

/**
 * Split a GST-inclusive amount into taxable value and tax.
 * taxable = round(gross × 100 / (100 + rate)); tax = gross − taxable.
 */
export function splitInclusive(grossPaise: number, gstRate: number): { taxablePaise: number; taxPaise: number } {
  if (!Number.isInteger(grossPaise)) throw new Error('grossPaise must be an integer');
  const taxablePaise = divRound(grossPaise * 100, 100 + gstRate);
  return { taxablePaise, taxPaise: grossPaise - taxablePaise };
}

export interface GstSplit {
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

/** Intra-state → CGST + SGST (odd paise to CGST); inter-state → IGST. */
export function splitGst(taxPaise: number, isInterState: boolean): GstSplit {
  if (isInterState) return { cgstPaise: 0, sgstPaise: 0, igstPaise: taxPaise };
  const sgstPaise = Math.floor(taxPaise / 2);
  return { cgstPaise: taxPaise - sgstPaise, sgstPaise, igstPaise: 0 };
}

export const isInterState = (sellerStateCode: string, placeOfSupplyStateCode: string): boolean =>
  sellerStateCode !== placeOfSupplyStateCode;
