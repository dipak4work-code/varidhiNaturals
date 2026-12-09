import 'dotenv/config';
import { Client } from 'pg';

/**
 * Local E2E only (never touches a non-localhost database):
 * - Repeated runs place many orders from one IP and trip the real rate limits (checkout 10/10 min): clear the counters.
 * - The checkout specs need online checkout, which is off while orders are taken on WhatsApp
 *   (Setting features.onlineCheckout). Turn it on for the run; global-teardown restores the previous value.
 */
export const isLocalDb = (url: string | undefined): url is string => !!url && /@(localhost|127\.0\.0\.1)[:/]/.test(url);

export default async function globalSetup() {
  const url = process.env.DATABASE_URL;
  if (!isLocalDb(url)) return;
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DELETE FROM rate_limit_hits');
    const { rows } = await client.query<{ v: boolean | null }>(`SELECT (value->>'onlineCheckout')::boolean AS v FROM settings WHERE key = 'features'`);
    process.env.E2E_PREV_ONLINE_CHECKOUT = String(rows[0]?.v ?? false);
    await client.query(`UPDATE settings SET value = jsonb_set(value, '{onlineCheckout}', 'true') WHERE key = 'features'`);
  } finally {
    await client.end();
  }
}
