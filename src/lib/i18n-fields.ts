/** Pick the Hindi or English value of a bilingual DB field pair (xxxEn / xxxHi), falling back to English. */
export function tr(locale: string, en: string, hi: string | null | undefined): string;
export function tr(locale: string, en: string | null | undefined, hi: string | null | undefined): string | null;
export function tr(locale: string, en: string | null | undefined, hi: string | null | undefined): string | null {
  if (locale === 'hi' && hi && hi.trim()) return hi;
  return en ?? null;
}

/** For JSON pairs stored as { en, hi }. */
export const trPair = (locale: string, v: { en: string; hi?: string | null }): string =>
  locale === 'hi' && v.hi ? v.hi : v.en;
