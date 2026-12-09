import 'server-only';
import { z } from 'zod';
import { assertRole, DomainError, NotFoundError, type Actor } from '../actor';
import { audit } from '../audit';
import { db } from '../db';
import { publishBlockers } from '../rules/publish';
import { getSetting } from '../settings';

/** Admin-side product operations (Phase 2 UI will call these). */

export async function publishProduct(actor: Actor, raw: unknown) {
  assertRole(actor, 'STAFF');
  const { productId } = z.object({ productId: z.string().min(1) }).parse(raw);
  const product = await db.product.findFirst({
    where: { id: productId, deletedAt: null },
    include: { images: true, variants: true },
  });
  if (!product) throw new NotFoundError();
  const contact = await getSetting('contact');
  const blockers = publishBlockers(product, { hasStoreCustomerCare: Boolean(contact.customerCarePhone && contact.customerCareEmail) });
  if (blockers.length) throw new DomainError('product.publishBlocked', { blockers });
  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id: productId }, data: { status: 'ACTIVE' } });
    await audit(actor, 'product.publish', 'Product', productId, { before: { status: product.status }, after: { status: 'ACTIVE' } }, tx);
  });
}

export async function softDeleteProduct(actor: Actor, raw: unknown) {
  assertRole(actor, 'ADMIN');
  const { productId } = z.object({ productId: z.string().min(1) }).parse(raw);
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id: productId }, data: { deletedAt: now } });
    await tx.variant.updateMany({ where: { productId, deletedAt: null }, data: { deletedAt: now } });
    await audit(actor, 'product.delete', 'Product', productId, { after: { deletedAt: now } }, tx);
  });
}
