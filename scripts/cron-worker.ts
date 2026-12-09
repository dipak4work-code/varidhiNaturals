/**
 * Tiny external pinger for /api/cron/jobs when the host has no sub-daily cron (e.g. Vercel Hobby).
 * Run anywhere with network access:  pnpm tsx scripts/cron-worker.ts
 * Env: CRON_TARGET (default http://localhost:3000), CRON_SECRET, CRON_INTERVAL_SECONDS (default 300).
 */
const target = (process.env.CRON_TARGET ?? 'http://localhost:3000').replace(/\/$/, '');
const secret = process.env.CRON_SECRET;
const everyMs = Number(process.env.CRON_INTERVAL_SECONDS ?? 300) * 1000;
if (!secret) throw new Error('CRON_SECRET is required');

async function tick() {
  try {
    const res = await fetch(`${target}/api/cron/jobs`, { headers: { authorization: `Bearer ${secret}` } });
    console.log(new Date().toISOString(), res.status, await res.text());
  } catch (e) {
    console.error(new Date().toISOString(), 'tick failed', e);
  }
}

void tick();
setInterval(() => void tick(), everyMs);
export {};
