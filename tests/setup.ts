import 'dotenv/config';

// Service tests always run against the separate test database.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.SESSION_SECRET ??= 'test-secret-test-secret-test-secret-1234';
