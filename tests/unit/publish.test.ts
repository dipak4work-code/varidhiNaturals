import { describe, expect, it } from 'vitest';
import { publishBlockers, type PublishCandidate } from '@/server/rules/publish';

const ok: PublishCandidate = {
  nameEn: 'Jaggery Powder', descriptionEn: 'Made from sugarcane juice.', descriptionHi: 'गन्ने के रस से।',
  ingredientsEn: 'Jaggery', netQuantityText: '1 kg', bestBeforeText: '12 months', storageEn: 'Cool, dry place',
  manufacturerText: 'Ankita Enterprises, Udaipur', countryOfOrigin: 'India', customerCareText: null, hsnCode: '1701',
  images: [{ kind: 'FRONT' }, { kind: 'BACK_LABEL' }],
  variants: [{ isActive: true, deletedAt: null, mrpPaise: 19900, pricePaise: 18500 }],
};

describe('publish validation', () => {
  it('complete product is publishable', () => {
    expect(publishBlockers(ok, { hasStoreCustomerCare: true })).toEqual([]);
  });

  it('lists every missing legal field', () => {
    const b = publishBlockers(
      { ...ok, images: [], ingredientsEn: '', netQuantityText: null, bestBeforeText: ' ', storageEn: null, manufacturerText: null, countryOfOrigin: '', variants: [] },
      { hasStoreCustomerCare: false },
    );
    expect(b).toEqual(expect.arrayContaining(['image.front', 'image.backLabel', 'ingredients', 'netQuantity', 'bestBefore', 'storage', 'manufacturer', 'countryOfOrigin', 'customerCare', 'variant']));
  });

  it('blocks price above MRP and banned claims', () => {
    expect(publishBlockers({ ...ok, variants: [{ isActive: true, deletedAt: null, mrpPaise: 100, pricePaise: 200 }] }, { hasStoreCustomerCare: true })).toContain('mrp');
    expect(publishBlockers({ ...ok, descriptionEn: 'Organic and chemical-free' }, { hasStoreCustomerCare: true })).toEqual(['claim:organic', 'claim:chemical-free']);
  });
});
