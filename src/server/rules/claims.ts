/**
 * Banned marketing claims (docs/PLAN.md §5). None of the products are certified organic, and health claims
 * are not permitted. Checked by a test over seed data + message files, and by services on every content save.
 */
export const BANNED_CLAIMS: ReadonlyArray<{ term: string; pattern: RegExp }> = [
  { term: 'organic', pattern: /\borganic(ally)?\b/i },
  { term: 'cures', pattern: /\bcure[sd]?\b/i },
  { term: 'diabetic-friendly', pattern: /\bdiabet(ic|es)[\s-]*friendly\b/i },
  { term: 'sugar-free', pattern: /\bsugar[\s-]*free\b/i },
  { term: 'weight loss', pattern: /\bweight[\s-]*loss\b/i },
  { term: 'chemical-free', pattern: /\bchemical[\s-]*free\b/i },
  // Hindi equivalents
  { term: 'जैविक (organic)', pattern: /जैविक|ऑर्गेनिक|आर्गेनिक/ },
  { term: 'शुगर फ्री (sugar-free)', pattern: /शुगर\s*फ्री|चीनी\s*मुक्त/ },
  { term: 'रसायन मुक्त (chemical-free)', pattern: /रसायन\s*मुक्त|केमिकल\s*फ्री/ },
  { term: 'इलाज (cure)', pattern: /इलाज|ठीक\s*करता/ },
  { term: 'वजन घटाने (weight loss)', pattern: /वज़?न\s*(घटा|कम\s*कर)/ },
];

export function findBannedClaims(text: string): string[] {
  return BANNED_CLAIMS.filter((c) => c.pattern.test(text)).map((c) => c.term);
}

/** Recursively scan any JSON-like value; returns `path: term` hits. */
export function scanForBannedClaims(value: unknown, path = '$'): string[] {
  if (typeof value === 'string') return findBannedClaims(value).map((t) => `${path}: ${t}`);
  if (Array.isArray(value)) return value.flatMap((v, i) => scanForBannedClaims(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => scanForBannedClaims(v, `${path}.${k}`));
  }
  return [];
}
