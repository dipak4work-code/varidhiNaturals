'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { toFailure, type ActionResult } from '@/server/action-result';
import { ForbiddenError } from '@/server/actor';
import { clientIp, getActor } from '@/server/auth';
import { rateLimit } from '@/server/rate-limit';
import { deleteAddress, saveAddress, setDefaultAddress } from '@/server/services/address.service';
import { getCartCount, reorder } from '@/server/services/cart.service';
import { submitReview } from '@/server/services/review.service';
import { updateSubscription } from '@/server/services/subscription.service';
import { requestAccountDeletion, updateProfile } from '@/server/services/user.service';

async function run<T>(tag: string, fn: () => Promise<T>, revalidate?: string): Promise<ActionResult<T>> {
  try {
    const ip = clientIp(await headers()) ?? 'unknown';
    if (!(await rateLimit(`account:ip:${ip}`, 60, 600))) return { ok: false, error: 'rateLimited' };
    const data = await fn();
    if (revalidate) revalidatePath(revalidate, 'layout');
    return { ok: true, data };
  } catch (e) {
    return toFailure(e, tag);
  }
}

export async function updateProfileAction(input: { name: string; email: string }) {
  return run('account.profile', async () => { await updateProfile(await getActor(), input); }, '/[locale]/account');
}

export async function saveAddressAction(input: unknown) {
  return run('account.address', async () => { await saveAddress(await getActor(), input); }, '/[locale]/account');
}

export async function deleteAddressAction(id: string) {
  return run('account.address', async () => { await deleteAddress(await getActor(), id); }, '/[locale]/account');
}

export async function setDefaultAddressAction(id: string) {
  return run('account.address', async () => { await setDefaultAddress(await getActor(), id); }, '/[locale]/account');
}

export async function reorderAction(orderNumber: string) {
  return run('account.reorder', async () => {
    const actor = await getActor();
    if (actor.kind !== 'USER') throw new ForbiddenError();
    const res = await reorder(actor, orderNumber);
    return { ...res, count: await getCartCount({ userId: actor.userId }) };
  });
}

export async function submitReviewAction(input: { productSlug: string; rating: number; text: string; authorName: string }) {
  return run('account.review', async () => { await submitReview(await getActor(), input); }, '/[locale]/account');
}

export async function subscriptionAction(id: string, action: 'pause' | 'resume' | 'skip' | 'cancel') {
  return run('account.subscription', async () => { await updateSubscription(await getActor(), { id, action }); }, '/[locale]/account');
}

export async function requestDeletionAction(reason: string) {
  return run('account.delete', async () => { await requestAccountDeletion(await getActor(), { reason: reason || undefined }); }, '/[locale]/account');
}
