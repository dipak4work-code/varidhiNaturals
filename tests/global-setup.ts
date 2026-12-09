import 'dotenv/config';
import { execSync } from 'node:child_process';

/** Apply migrations to the test database once per run. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.example)');
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: url, CI: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
}
