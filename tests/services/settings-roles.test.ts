import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenError, type Actor } from '@/server/actor';
import { db } from '@/server/db';
import { publishProduct } from '@/server/services/product.service';
import { setUserRole } from '@/server/services/user.service';
import { getSetting, updateSetting } from '@/server/settings';
import { SETTING_DEFAULTS } from '@/server/settings/schemas';
import { makeUser, resetDb } from './helpers';

beforeEach(resetDb);
afterAll(() => db.$disconnect());

const asActor = (u: { id: string; role: 'CUSTOMER' | 'STAFF' | 'ADMIN' }): Actor => ({ kind: 'USER', userId: u.id, role: u.role });

describe('settings', () => {
  it('falls back to defaults when missing', async () => {
    expect(await getSetting('delivery')).toEqual(SETTING_DEFAULTS.delivery);
  });

  it('admin update is validated and audited', async () => {
    const admin = asActor(await makeUser('ADMIN'));
    const next = { ...SETTING_DEFAULTS.cod, feePaise: 3900 };
    await updateSetting(admin, 'cod', next);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: 'setting.update', entityId: 'cod' } });
    expect(log.before).toMatchObject({ feePaise: 4900 });
    expect(log.after).toMatchObject({ feePaise: 3900 });
    await expect(updateSetting(admin, 'cod', { ...next, feePaise: -1 })).rejects.toThrow();
  });

  it('non-admins cannot change settings', async () => {
    const staff = asActor(await makeUser('STAFF'));
    await expect(updateSetting(staff, 'cod', SETTING_DEFAULTS.cod)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateSetting({ kind: 'GUEST' }, 'cod', SETTING_DEFAULTS.cod)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('roles in services', () => {
  it('only admins can change roles, and cannot demote themselves', async () => {
    const adminUser = await makeUser('ADMIN', '+919800000001');
    const customer = await makeUser('CUSTOMER', '+919800000002');
    await expect(setUserRole(asActor(customer), { userId: customer.id, role: 'ADMIN' })).rejects.toBeInstanceOf(ForbiddenError);
    await setUserRole(asActor(adminUser), { userId: customer.id, role: 'STAFF' });
    expect((await db.user.findUniqueOrThrow({ where: { id: customer.id } })).role).toBe('STAFF');
    await expect(setUserRole(asActor(adminUser), { userId: adminUser.id, role: 'CUSTOMER' })).rejects.toMatchObject({ code: 'user.cannotDemoteSelf' });
  });

  it('publishing requires STAFF and complete legal fields', async () => {
    const staff = asActor(await makeUser('STAFF'));
    const cat = await db.category.create({ data: { slug: 'c', nameEn: 'C', nameHi: 'सी' } });
    const p = await db.product.create({
      data: { slug: 'p', categoryId: cat.id, nameEn: 'P', nameHi: 'पी', descriptionEn: 'd', descriptionHi: 'd', hsnCode: '1701', gstRate: 5 },
    });
    await expect(publishProduct({ kind: 'GUEST' }, { productId: p.id })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(publishProduct(staff, { productId: p.id })).rejects.toMatchObject({ code: 'product.publishBlocked' });
  });
});
