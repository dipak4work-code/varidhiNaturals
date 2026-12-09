import 'server-only';
import { z } from 'zod';
import { normalizeIndianMobile } from '@/lib/india';
import { DomainError, type Actor } from '../actor';
import { audit } from '../audit';
import { db } from '../db';
import { rateLimit } from '../rate-limit';

export const bulkEnquiryInput = z.object({
  name: z.string().trim().min(2, 'name').max(80),
  phone: z.string().transform((v, ctx) => {
    const p = normalizeIndianMobile(v);
    if (!p) {
      ctx.addIssue({ code: 'custom', message: 'phone' });
      return z.NEVER;
    }
    return p;
  }),
  email: z.union([z.email('email').max(120), z.literal('')]).optional().transform((v) => v || undefined),
  business: z.string().trim().max(120).optional().transform((v) => v || undefined),
  city: z.string().trim().min(2, 'city').max(80),
  products: z.string().trim().min(2, 'products').max(300),
  quantity: z.string().trim().min(1, 'quantity').max(80),
  message: z.string().trim().max(1000).optional().transform((v) => v || undefined),
});
export type BulkEnquiryInput = z.input<typeof bulkEnquiryInput>;

/**
 * Stores a bulk enquiry and queues an owner alert (WhatsApp/email job, delivered by the M5 worker).
 * Rate limited to 5 per IP per hour.
 */
export async function createBulkEnquiry(actor: Actor, raw: unknown, ip?: string) {
  const parsed = bulkEnquiryInput.safeParse(raw);
  if (!parsed.success) {
    throw new DomainError('enquiry.invalid', { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] });
  }
  if (ip && !(await rateLimit(`enquiry:ip:${ip}`, 5, 3600))) throw new DomainError('rateLimited');

  return db.$transaction(async (tx) => {
    const enquiry = await tx.bulkEnquiry.create({ data: parsed.data });
    await tx.job.create({ data: { type: 'owner.bulkEnquiryAlert', payload: { enquiryId: enquiry.id }, dedupeKey: `bulk:${enquiry.id}` } });
    await audit(actor, 'enquiry.create', 'BulkEnquiry', enquiry.id, { after: { city: enquiry.city, products: enquiry.products } }, tx);
    return { id: enquiry.id };
  });
}
