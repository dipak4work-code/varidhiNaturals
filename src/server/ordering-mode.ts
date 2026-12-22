import type { FeatureSettings } from '@/server/settings/schemas';

/**
 * Deployment-level ordering mode. `ORDERING_MODE=whatsapp` (owner, 2026-12-09): orders are taken on WhatsApp and paid
 * offline, so the deployment runs without Razorpay, MSG91 or R2. It forces online checkout off whatever the
 * `features.onlineCheckout` setting says, hides customer login/account (no OTP SMS provider yet), and relaxes the
 * production env check for those services (src/server/env-check.ts).
 */
export const isWhatsAppOrdering = (env: NodeJS.ProcessEnv = process.env): boolean => env.ORDERING_MODE === 'whatsapp';

export const onlineCheckoutOn = (features: Pick<FeatureSettings, 'onlineCheckout'>): boolean => features.onlineCheckout && !isWhatsAppOrdering();
