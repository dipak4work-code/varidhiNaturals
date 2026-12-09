import 'server-only';
import { cache } from 'react';
import { assertRole, type Actor } from '../actor';
import { audit } from '../audit';
import { db } from '../db';
import { SETTING_DEFAULTS, SETTING_SCHEMAS, type SettingKey, type SettingValue } from './schemas';
import type { Prisma } from '@/generated/prisma/client';

/**
 * Typed setting read. Falls back to the default when the row is missing; an invalid stored value
 * is logged and replaced by the default rather than breaking checkout.
 */
async function readSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const row = await db.setting.findUnique({ where: { key } });
  if (!row) return SETTING_DEFAULTS[key];
  const parsed = SETTING_SCHEMAS[key].safeParse(row.value);
  if (!parsed.success) {
    console.error(`[settings] invalid stored value for "${key}", using default`, parsed.error.issues);
    return SETTING_DEFAULTS[key];
  }
  return parsed.data as SettingValue<K>;
}

/** Per-request memoised. */
export const getSetting = cache(readSetting) as <K extends SettingKey>(key: K) => Promise<SettingValue<K>>;

export async function getSettings<K extends SettingKey>(...keys: K[]): Promise<{ [P in K]: SettingValue<P> }> {
  const values = await Promise.all(keys.map((k) => getSetting(k)));
  return Object.fromEntries(keys.map((k, i) => [k, values[i]])) as { [P in K]: SettingValue<P> };
}

/** ADMIN only. Validates, saves and audits. */
export async function updateSetting<K extends SettingKey>(actor: Actor, key: K, value: unknown): Promise<SettingValue<K>> {
  assertRole(actor, 'ADMIN');
  const next = SETTING_SCHEMAS[key].parse(value) as SettingValue<K>;
  const before = await readSetting(key);
  await db.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key },
      create: { key, value: next as Prisma.InputJsonValue, updatedBy: actor.kind === 'USER' ? actor.userId : null },
      update: { value: next as Prisma.InputJsonValue, updatedBy: actor.kind === 'USER' ? actor.userId : null },
    });
    await audit(actor, 'setting.update', 'Setting', key, { before, after: next }, tx);
  });
  return next;
}
