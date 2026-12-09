/** Runs `lhci autorun` with the installed Edge/Chrome when CHROME_PATH is not set (no browser download on this machine). */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chrome = candidates.find((p) => existsSync(p));
const env = { ...process.env, ...(chrome ? { CHROME_PATH: chrome } : {}) };
const r = spawnSync('pnpm', ['exec', 'lhci', 'autorun', ...process.argv.slice(2)], { stdio: 'inherit', env, shell: true });
process.exit(r.status ?? 1);
