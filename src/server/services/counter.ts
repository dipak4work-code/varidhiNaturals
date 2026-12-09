import 'server-only';
import type { Tx } from '../db';

/**
 * Next value of a named counter, inside the caller's transaction. The row lock is held until commit, and a rollback
 * also rolls the increment back, so numbers have no gaps (order numbers, per-FY invoice series).
 */
export async function nextCounter(tx: Tx, key: string): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO counters (key, value) VALUES (${key}, 1)
    ON CONFLICT (key) DO UPDATE SET value = counters.value + 1
    RETURNING value`;
  return rows[0]!.value;
}
