import 'server-only';
import { z } from 'zod';
import { db } from '../db';
import { DomainError, ForbiddenError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { GST_STATES, normalizeIndianMobile } from '@/lib/india';

function userId(actor: Actor): string {
  if (actor.kind !== 'USER') throw new ForbiddenError();
  return actor.userId;
}

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const addressInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'name').max(80, 'name'),
  phone: z.string().transform((v, ctx) => {
    const p = normalizeIndianMobile(v);
    if (!p) ctx.addIssue({ code: 'custom', message: 'phone' });
    return p ?? '';
  }),
  line1: z.string().trim().min(3, 'line1').max(120, 'line1'),
  line2: opt(120),
  landmark: opt(80),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'pincode'),
  city: z.string().trim().min(2, 'city').max(60, 'city'),
  stateCode: z.string().refine((c) => c in GST_STATES, 'stateCode'),
  isDefault: z.boolean().default(false),
});

export async function listAddresses(actor: Actor) {
  return db.address.findMany({ where: { userId: userId(actor) }, orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }] });
}

/** Create or update one of the caller's addresses. The first address (or one marked default) becomes the default. */
export async function saveAddress(actor: Actor, raw: unknown) {
  const uid = userId(actor);
  const parsed = addressInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('address.invalid', { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? i.message)))] });
  const { id, stateCode, ...rest } = parsed.data;
  const data = { ...rest, stateCode, state: GST_STATES[stateCode]! };
  return db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.address.findFirst({ where: { id, userId: uid } });
      if (!before) throw new NotFoundError('address');
    }
    const count = await tx.address.count({ where: { userId: uid } });
    const makeDefault = data.isDefault || count === 0 || (id !== undefined && count === 1);
    if (makeDefault) await tx.address.updateMany({ where: { userId: uid }, data: { isDefault: false } });
    const saved = id
      ? await tx.address.update({ where: { id }, data: { ...data, isDefault: makeDefault || undefined } })
      : await tx.address.create({ data: { ...data, userId: uid, isDefault: makeDefault } });
    await audit(actor, id ? 'address.update' : 'address.create', 'Address', saved.id, { after: { pincode: saved.pincode, isDefault: saved.isDefault } }, tx);
    return saved;
  });
}

export async function setDefaultAddress(actor: Actor, id: string) {
  const uid = userId(actor);
  await db.$transaction(async (tx) => {
    const a = await tx.address.findFirst({ where: { id, userId: uid } });
    if (!a) throw new NotFoundError('address');
    await tx.address.updateMany({ where: { userId: uid }, data: { isDefault: false } });
    await tx.address.update({ where: { id }, data: { isDefault: true } });
    await audit(actor, 'address.setDefault', 'Address', id, {}, tx);
  });
}

/** Delete an address. Refused while a subscription (any status, kept for history) points to it. A new default is picked if needed. */
export async function deleteAddress(actor: Actor, id: string) {
  const uid = userId(actor);
  await db.$transaction(async (tx) => {
    const a = await tx.address.findFirst({ where: { id, userId: uid } });
    if (!a) throw new NotFoundError('address');
    if (await tx.subscription.count({ where: { addressId: id } })) throw new DomainError('address.inUse');
    await tx.address.delete({ where: { id } });
    if (a.isDefault) {
      const next = await tx.address.findFirst({ where: { userId: uid }, orderBy: { updatedAt: 'desc' } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    await audit(actor, 'address.delete', 'Address', id, { before: { pincode: a.pincode } }, tx);
  });
}
