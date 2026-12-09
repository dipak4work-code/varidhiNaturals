import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { getProductBySlug, listCombos, listPackSizes, listProducts } from '@/server/services/catalog.service';
import { checkPincode } from '@/server/services/delivery.service';
import { createBulkEnquiry } from '@/server/services/enquiry.service';
import { seedAll } from '../../prisma/seed-lib';
import { resetDb } from './helpers';

beforeAll(async () => {
  await resetDb();
  await seedAll(db);
});
afterAll(() => db.$disconnect());

describe('catalogue', () => {
  it('lists visible products including coming-soon, excluding drafts and deleted', async () => {
    await db.product.update({ where: { slug: 'desi-khand' }, data: { deletedAt: new Date() } });
    const slugs = (await listProducts({})).map((p) => p.slug);
    expect(slugs).toContain('kachi-ghani-mustard-oil');
    expect(slugs).not.toContain('desi-khand');
    await db.product.update({ where: { slug: 'desi-khand' }, data: { deletedAt: null } });
  });

  it('filters by category and pack size, sorts by price', async () => {
    expect((await listProducts({ category: 'salt' })).map((p) => p.slug)).toEqual(['himalayan-pink-salt']);
    const half = await listProducts({ size: 500 });
    expect(half.map((p) => p.slug)).toEqual(['desi-gud']);
    expect(half[0]!.variants[0]!.sku).toBe('DG-500G');
    const asc = (await listProducts({ sort: 'price_asc' })).filter((p) => p.variants.length).map((p) => p.variants[0]!.pricePaise);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(await listPackSizes()).toEqual([500, 1000]);
  });

  it('search matches English, Hindi and category names; ignores LIKE wildcards', async () => {
    expect((await listProducts({ q: 'jaggery' })).map((p) => p.slug)).toEqual(expect.arrayContaining(['jaggery-powder', 'desi-gud']));
    expect((await listProducts({ q: 'सेंधा' })).map((p) => p.slug)).toEqual(['himalayan-pink-salt']);
    expect(await listProducts({ q: '%' })).toHaveLength(6);
  });

  it('bad sort values fall back to featured', async () => {
    await expect(listProducts({ sort: 'drop table' })).resolves.toHaveLength(6);
  });

  it('product detail has legal fields, images and FBT', async () => {
    const p = (await getProductBySlug('jaggery-powder'))!;
    expect(p.images.map((i) => i.kind)).toEqual(['FRONT', 'BACK_LABEL']);
    expect(p.manufacturerText).toContain('Ankita Enterprises');
    expect(p.boughtTogether.map((b) => b.relatedProduct.slug)).toEqual(['desi-gud', 'himalayan-pink-salt']);
  });

  it('combos compare-at equals sum of component prices', async () => {
    for (const c of await listCombos()) {
      expect(c.items.reduce((a, i) => a + i.variant.pricePaise * i.qty, 0)).toBe(c.compareAtPaise);
    }
  });
});

describe('pincode check', () => {
  it('Udaipur local: local delivery + COD', async () => {
    expect(await checkPincode({ pincode: '313001' })).toMatchObject({ serviceable: true, deliveryType: 'LOCAL', codAvailable: true, city: 'Udaipur', stateCode: '08' });
  });

  it('Ahmedabad: local delivery with COD', async () => {
    expect(await checkPincode({ pincode: '380015' })).toMatchObject({ deliveryType: 'LOCAL', codAvailable: true, stateCode: '24' });
  });

  it('Udaipur district outside the local list: courier, COD when the courier supports it', async () => {
    expect(await checkPincode({ pincode: '313011' })).toMatchObject({ deliveryType: 'COURIER', codAvailable: true });
  });

  it('elsewhere: prepaid only', async () => {
    expect(await checkPincode({ pincode: '302001' })).toMatchObject({ serviceable: true, codAvailable: false });
  });

  it('unserviceable and invalid pincodes', async () => {
    // The mock courier treats 99xxxx as unserviceable.
    expect(await checkPincode({ pincode: '990001' })).toMatchObject({ serviceable: false, codAvailable: false });
    await expect(checkPincode({ pincode: '01234' })).rejects.toMatchObject({ code: 'pincode.invalid' });
  });
});

describe('bulk enquiry', () => {
  const valid = { name: 'Asha', phone: '98290 12345', city: 'Udaipur', products: 'Jaggery powder', quantity: '50 kg/month', email: '' };

  it('stores the enquiry, queues an owner alert and audits', async () => {
    const { id } = await createBulkEnquiry({ kind: 'GUEST' }, valid, '10.0.0.1');
    expect(await db.bulkEnquiry.findUniqueOrThrow({ where: { id } })).toMatchObject({ phone: '+919829012345', email: null });
    expect(await db.job.count({ where: { type: 'owner.bulkEnquiryAlert', dedupeKey: `bulk:${id}` } })).toBe(1);
    expect(await db.auditLog.count({ where: { entity: 'BulkEnquiry', entityId: id } })).toBe(1);
  });

  it('reports invalid fields', async () => {
    await expect(createBulkEnquiry({ kind: 'GUEST' }, { ...valid, phone: '123', city: '' })).rejects.toMatchObject({
      code: 'enquiry.invalid',
      details: { fields: ['phone', 'city'] },
    });
  });

  it('rate limits per IP', async () => {
    for (let i = 0; i < 4; i++) await createBulkEnquiry({ kind: 'GUEST' }, valid, '10.0.0.9');
    await createBulkEnquiry({ kind: 'GUEST' }, valid, '10.0.0.9');
    await expect(createBulkEnquiry({ kind: 'GUEST' }, valid, '10.0.0.9')).rejects.toMatchObject({ code: 'rateLimited' });
  });
});
