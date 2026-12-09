import { timingSafeEqual } from 'node:crypto';

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; the external pinger / VPS worker must do the same. */
export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get('authorization') ?? '';
  const want = `Bearer ${secret}`;
  return !!secret && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
