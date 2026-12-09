import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findBannedClaims, scanForBannedClaims } from '@/server/rules/claims';
import * as catalog from '../../prisma/seed-data/catalog';
import * as content from '../../prisma/seed-data/content';
import { SETTING_DEFAULTS } from '@/server/settings/schemas';

describe('banned claims guard', () => {
  it('detects banned words in EN and HI', () => {
    expect(findBannedClaims('100% Organic jaggery')).toContain('organic');
    expect(findBannedClaims('organically grown')).toContain('organic');
    expect(findBannedClaims('Sugar-free sweetener')).toContain('sugar-free');
    expect(findBannedClaims('great for weight loss')).toContain('weight loss');
    expect(findBannedClaims('diabetic friendly')).toContain('diabetic-friendly');
    expect(findBannedClaims('chemical free processing')).toContain('chemical-free');
    expect(findBannedClaims('cures acidity')).toContain('cures');
    expect(findBannedClaims('जैविक गुड़')).toHaveLength(1);
    expect(findBannedClaims('Swap white sugar. Keep the taste.')).toEqual([]);
    expect(findBannedClaims('secure checkout')).toEqual([]); // "cure" only as a whole word
  });

  it('seed catalogue, content and settings contain no banned claims', () => {
    expect(scanForBannedClaims({ catalog, content, SETTING_DEFAULTS })).toEqual([]);
  });

  it('message files contain no banned claims', () => {
    const dir = join(process.cwd(), 'messages');
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      const hits = scanForBannedClaims(JSON.parse(readFileSync(join(dir, f), 'utf8')), f);
      expect(hits).toEqual([]);
    }
  });
});
