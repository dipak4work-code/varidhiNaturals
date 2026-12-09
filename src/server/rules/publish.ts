import { findBannedClaims } from './claims';

/** Minimal shape needed to decide whether a product may be published (legal metrology, docs/PLAN.md §5). */
export interface PublishCandidate {
  nameEn: string;
  descriptionEn: string;
  descriptionHi: string;
  ingredientsEn: string | null;
  netQuantityText: string | null;
  bestBeforeText: string | null;
  storageEn: string | null;
  manufacturerText: string | null;
  countryOfOrigin: string | null;
  customerCareText: string | null;
  hsnCode: string;
  images: Array<{ kind: string }>;
  variants: Array<{ isActive: boolean; deletedAt: Date | null; mrpPaise: number; pricePaise: number }>;
}

export type PublishBlocker =
  | 'image.front' | 'image.backLabel' | 'ingredients' | 'netQuantity' | 'bestBefore' | 'storage'
  | 'manufacturer' | 'countryOfOrigin' | 'customerCare' | 'hsn' | 'variant' | 'mrp' | `claim:${string}`;

const blank = (s: string | null | undefined) => !s || s.trim() === '';

/** Returns every reason the product cannot be published; empty array = publishable. */
export function publishBlockers(p: PublishCandidate, opts: { hasStoreCustomerCare: boolean }): PublishBlocker[] {
  const out: PublishBlocker[] = [];
  if (!p.images.some((i) => i.kind === 'FRONT')) out.push('image.front');
  if (!p.images.some((i) => i.kind === 'BACK_LABEL')) out.push('image.backLabel');
  if (blank(p.ingredientsEn)) out.push('ingredients');
  if (blank(p.netQuantityText)) out.push('netQuantity');
  if (blank(p.bestBeforeText)) out.push('bestBefore');
  if (blank(p.storageEn)) out.push('storage');
  if (blank(p.manufacturerText)) out.push('manufacturer');
  if (blank(p.countryOfOrigin)) out.push('countryOfOrigin');
  if (blank(p.customerCareText) && !opts.hasStoreCustomerCare) out.push('customerCare');
  if (!/^\d{4,8}$/.test(p.hsnCode)) out.push('hsn');
  const live = p.variants.filter((v) => v.isActive && !v.deletedAt);
  if (live.length === 0) out.push('variant');
  if (live.some((v) => v.mrpPaise <= 0 || v.pricePaise > v.mrpPaise)) out.push('mrp');
  const text = [p.nameEn, p.descriptionEn, p.descriptionHi, p.ingredientsEn ?? ''].join('\n');
  for (const term of findBannedClaims(text)) out.push(`claim:${term}`);
  return out;
}
