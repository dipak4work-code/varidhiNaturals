import { describe, expect, it } from 'vitest';
import { checkProductionEnv, isLiveDeployment } from '@/server/env-check';

const good = {
  SESSION_SECRET: 'a'.repeat(64), CRON_SECRET: 'b'.repeat(40), NEXT_PUBLIC_SITE_URL: 'https://varidhi.example',
  OTP_PROVIDER: 'msg91', PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'w',
  STORAGE_DRIVER: 's3', SHIPPING_PROVIDER: 'shiprocket', MESSAGING_PROVIDER: 'interakt', EMAIL_PROVIDER: 'resend', OWNER_ALERT_EMAIL: 'o@x.in', VERCEL: '1',
} as unknown as NodeJS.ProcessEnv;

describe('production env check', () => {
  it('passes a complete live configuration', () => {
    expect(checkProductionEnv(good)).toEqual({ errors: [], warnings: [] });
  });

  it('refuses dev defaults: console OTP, mock payments, placeholder secrets, local storage on Vercel, http URL', () => {
    const { errors } = checkProductionEnv({
      ...good, OTP_PROVIDER: 'console', PAYMENT_PROVIDER: 'mock', ALLOW_MOCK_PAYMENTS: '1', SESSION_SECRET: 'change-me-to-a-long-random-string',
      CRON_SECRET: 'change-me', STORAGE_DRIVER: 'local', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    } as NodeJS.ProcessEnv);
    expect(errors).toHaveLength(7);
  });

  it('warns (but allows) test-mode Razorpay and missing messaging providers', () => {
    const { errors, warnings } = checkProductionEnv({ ...good, RAZORPAY_KEY_ID: 'rzp_test_x', MESSAGING_PROVIDER: 'console' } as NodeJS.ProcessEnv);
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(2);
  });

  it('WhatsApp ordering mode: OTP, payment and storage become warnings; secrets and URL still required', () => {
    const wa = {
      SESSION_SECRET: 'a'.repeat(64), CRON_SECRET: 'b'.repeat(40), NEXT_PUBLIC_SITE_URL: 'https://varidhi.vercel.app',
      ORDERING_MODE: 'whatsapp', OTP_PROVIDER: 'console', PAYMENT_PROVIDER: 'mock', STORAGE_DRIVER: 'local', VERCEL: '1',
    } as unknown as NodeJS.ProcessEnv;
    const r = checkProductionEnv(wa);
    expect(r.errors).toEqual([]);
    expect(r.warnings.join(' ')).toMatch(/ORDERING_MODE=whatsapp.*OTP_PROVIDER.*PAYMENT_PROVIDER.*STORAGE_DRIVER/);
    expect(checkProductionEnv({ ...wa, ALLOW_MOCK_PAYMENTS: '1', CRON_SECRET: 'change-me' } as NodeJS.ProcessEnv).errors).toHaveLength(2);
  });

  it('is only enforced on live deployments', () => {
    expect(isLiveDeployment({ VERCEL_ENV: 'preview' } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isLiveDeployment({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isLiveDeployment({ VERCEL_ENV: 'production' } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(isLiveDeployment({ APP_ENV: 'production' } as unknown as NodeJS.ProcessEnv)).toBe(true);
  });
});
