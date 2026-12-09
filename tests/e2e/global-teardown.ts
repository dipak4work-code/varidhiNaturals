import 'dotenv/config';
import { Client } from 'pg';
import { isLocalDb } from './global-setup';

/** Restores Setting features.onlineCheckout to its value before the run (see global-setup). */
export default async function globalTeardown() {
  const url = process.env.DATABASE_URL;
  if (!isLocalDb(url)) return;
  const prev = process.env.E2E_PREV_ONLINE_CHECKOUT === 'true';
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`UPDATE settings SET value = jsonb_set(value, '{onlineCheckout}', $1::jsonb) WHERE key = 'features'`, [JSON.stringify(prev)]);
  } finally {
    await client.end();
  }
}
