/**
 * Production configuration check, run once at server start (src/instrumentation.ts).
 * Only enforced on a live deployment (VERCEL_ENV=production on Vercel, APP_ENV=production in Docker), so local
 * `next start` smoke tests with console/mock providers keep working.
 * Errors stop the server: an unsafe or non-working setup must not take orders. Warnings are logged.
 */
export function checkProductionEnv(env: NodeJS.ProcessEnv = process.env): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const weak = (v: string | undefined, min: number) => !v || v.length < min || /change-me/i.test(v);

  if (weak(env.SESSION_SECRET, 32)) errors.push('SESSION_SECRET must be a random string of 32+ characters.');
  if (weak(env.CRON_SECRET, 24)) errors.push('CRON_SECRET must be a random string of 24+ characters.');
  if (!env.NEXT_PUBLIC_SITE_URL?.startsWith('https://')) errors.push('NEXT_PUBLIC_SITE_URL must be the https:// production domain.');
  // ORDERING_MODE=whatsapp: no online checkout, login or invoices, so OTP, payment and storage are not needed yet.
  const whatsapp = env.ORDERING_MODE === 'whatsapp';
  const needed = (msg: string) => (whatsapp ? warnings : errors).push(msg);
  if (whatsapp) warnings.push('ORDERING_MODE=whatsapp: online checkout and customer login are off; orders are taken on WhatsApp.');
  if (env.OTP_PROVIDER !== 'msg91') needed('OTP_PROVIDER must be msg91 (console only prints codes to the log, so nobody can log in).');
  if (env.PAYMENT_PROVIDER !== 'razorpay') needed('PAYMENT_PROVIDER must be razorpay.');
  if (env.ALLOW_MOCK_PAYMENTS) errors.push('ALLOW_MOCK_PAYMENTS must not be set in production.');
  if (env.PAYMENT_PROVIDER === 'razorpay' && (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET || !env.RAZORPAY_WEBHOOK_SECRET)) {
    errors.push('RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are required.');
  }
  if (env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) warnings.push('Razorpay is in TEST mode (rzp_test_ key): no real money is collected.');
  if (env.VERCEL && env.STORAGE_DRIVER !== 's3') needed('STORAGE_DRIVER must be s3 on Vercel (its filesystem is read-only; invoices would be lost).');
  if (env.SHIPPING_PROVIDER !== 'shiprocket') warnings.push('SHIPPING_PROVIDER is mock: courier orders will not be booked.');
  if (!env.MESSAGING_PROVIDER || env.MESSAGING_PROVIDER === 'console') warnings.push('MESSAGING_PROVIDER is console: no WhatsApp messages (incl. COD confirmation) are sent.');
  if (env.EMAIL_PROVIDER !== 'resend') warnings.push('EMAIL_PROVIDER is console: no emails are sent.');
  if (!env.OWNER_ALERT_EMAIL) warnings.push('OWNER_ALERT_EMAIL is not set: new-order alerts only go to the log.');
  return { errors, warnings };
}

export function isLiveDeployment(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === 'production' || env.APP_ENV === 'production';
}
