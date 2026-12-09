'use server';

import { headers } from 'next/headers';
import { DomainError } from '@/server/actor';
import { clientIp, getActor } from '@/server/auth';
import { createBulkEnquiry } from '@/server/services/enquiry.service';

export type BulkState = { status: 'idle' | 'ok' | 'error'; error?: string; fields?: string[]; values?: Record<string, string> };

const FIELDS = ['name', 'phone', 'email', 'business', 'city', 'products', 'quantity', 'message'] as const;

export async function submitBulkEnquiry(_prev: BulkState, formData: FormData): Promise<BulkState> {
  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? '')]));
  // Honeypot: bots fill hidden fields; pretend success.
  if (String(formData.get('website') ?? '')) return { status: 'ok' };
  try {
    await createBulkEnquiry(await getActor(), values, clientIp(await headers()));
    return { status: 'ok' };
  } catch (e) {
    if (e instanceof DomainError) {
      return { status: 'error', error: e.code, fields: (e.details?.fields as string[] | undefined) ?? [], values };
    }
    console.error('[bulk]', e);
    return { status: 'error', error: 'generic', values };
  }
}
