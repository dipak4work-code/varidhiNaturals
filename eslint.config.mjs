import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/** Only these layers may import the Prisma client (docs/PLAN.md §3 hard rule). */
const DB_ALLOWED = [
  'src/server/services/**',
  'src/server/auth/**',
  'src/server/jobs/**',
  'src/server/db.ts',
  'src/server/audit.ts',
  'src/server/settings/**',
  'src/server/rate-limit.ts',
  'prisma/**',
  'tests/**',
];

const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'tools/**', 'src/generated/**', 'next-env.d.ts', 'storage/**', 'public/**', 'test-results/**', 'playwright-report/**'],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: DB_ALLOWED,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@/server/db', '**/server/db'], message: 'Call a service in src/server/services instead of using Prisma directly.' },
            { group: ['@/generated/prisma/client', '**/generated/prisma/client'], message: 'Prisma client is server-layer only.' },
          ],
        },
      ],
    },
  },
];
export default config;
