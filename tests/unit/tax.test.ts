import { describe, expect, it } from 'vitest';
import { isInterState, splitGst, splitInclusive } from '@/server/rules/tax';

describe('tax', () => {
  it('extracts GST from an inclusive price', () => {
    // ₹185 @5%: taxable 176.19, tax 8.81
    expect(splitInclusive(18500, 5)).toEqual({ taxablePaise: 17619, taxPaise: 881 });
    expect(splitInclusive(11900, 0)).toEqual({ taxablePaise: 11900, taxPaise: 0 });
    expect(splitInclusive(5900, 18)).toEqual({ taxablePaise: 5000, taxPaise: 900 });
  });

  it('taxable + tax always equals gross', () => {
    for (let g = 0; g < 5000; g += 7) {
      for (const r of [0, 5, 12, 18]) {
        const { taxablePaise, taxPaise } = splitInclusive(g, r);
        expect(taxablePaise + taxPaise).toBe(g);
      }
    }
  });

  it('intra-state splits CGST/SGST with odd paise to CGST', () => {
    expect(splitGst(881, false)).toEqual({ cgstPaise: 441, sgstPaise: 440, igstPaise: 0 });
    expect(splitGst(880, false)).toEqual({ cgstPaise: 440, sgstPaise: 440, igstPaise: 0 });
  });

  it('inter-state uses IGST', () => {
    expect(splitGst(881, true)).toEqual({ cgstPaise: 0, sgstPaise: 0, igstPaise: 881 });
    expect(isInterState('08', '08')).toBe(false);
    expect(isInterState('08', '24')).toBe(true);
  });
});
