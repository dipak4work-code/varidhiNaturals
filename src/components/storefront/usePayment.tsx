'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { confirmPaymentAction, mockPayAction } from '@/app/[locale]/order/[number]/actions';
import { buttonClass } from '@/components/ui/Button';
import { formatPaise } from '@/lib/money';
import type { CheckoutPayment } from '@/server/services/payment.service';

export type PayOutcome = 'paid' | 'dismissed' | 'failed';

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}
interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', cb: () => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise: Promise<void> | null = null;
function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Razorpay script failed to load'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Opens the gateway for a prepaid order and resolves when the customer pays, fails or closes it.
 * Success is verified server-side (signature check) before resolving 'paid'.
 * With the mock provider (dev/test) a small sheet with "Simulate success / failure" is shown instead.
 */
export function usePayment() {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const [mock, setMock] = useState<CheckoutPayment | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((o: PayOutcome) => void) | null>(null);

  const pay = useCallback(async (p: CheckoutPayment): Promise<PayOutcome> => {
    if (p.provider === 'mock') {
      setMock(p);
      return new Promise<PayOutcome>((resolve) => (resolver.current = resolve));
    }
    await loadRazorpay();
    return new Promise<PayOutcome>((resolve) => {
      let settled = false;
      const done = (o: PayOutcome) => {
        if (!settled) {
          settled = true;
          resolve(o);
        }
      };
      const rzp = new window.Razorpay!({
        key: p.keyId,
        amount: p.amountPaise,
        currency: p.currency,
        order_id: p.providerOrderId,
        name: 'Varidhi Naturals',
        description: p.orderNumber,
        prefill: { name: p.prefill.name, contact: p.prefill.contact, email: p.prefill.email ?? undefined, ...(p.method ? { method: p.method } : {}) },
        notes: { orderNumber: p.orderNumber },
        theme: { color: '#1F4D0B' },
        handler: async (r: RazorpayResponse) => {
          const res = await confirmPaymentAction({
            orderNumber: p.orderNumber,
            providerOrderId: r.razorpay_order_id,
            providerPaymentId: r.razorpay_payment_id,
            signature: r.razorpay_signature,
          });
          // If verification failed, the webhook still settles the payment; the order page shows the latest status.
          done(res.ok ? 'paid' : 'failed');
        },
        modal: { ondismiss: () => done('dismissed'), confirm_close: true },
      });
      rzp.on('payment.failed', () => {
        // Razorpay keeps its modal open so the customer can retry; we only resolve on success/dismiss.
      });
      rzp.open();
    });
  }, []);

  const finishMock = async (outcome: 'success' | 'fail' | 'close') => {
    const p = mock;
    if (!p) return;
    if (outcome === 'close') {
      setMock(null);
      return resolver.current?.('dismissed');
    }
    setBusy(true);
    const res = await mockPayAction(p.orderNumber, outcome);
    setBusy(false);
    setMock(null);
    resolver.current?.(res.ok && !res.data.failed ? 'paid' : 'failed');
  };

  const sheet = mock ? (
    <div role="dialog" aria-modal="true" aria-labelledby="mock-pay-title" className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 md:items-center">
      <div className="w-full max-w-sm rounded-card bg-paper p-6 shadow-xl">
        <h2 id="mock-pay-title" className="text-xl">{t('mockTitle')}</h2>
        <p className="mt-2 text-ink-muted">{t('mockBody')}</p>
        <p className="mt-3 text-2xl font-bold">{formatPaise(mock.amountPaise)}</p>
        <p className="text-sm text-ink-muted">{mock.orderNumber}</p>
        <div className="mt-5 grid gap-2">
          <button type="button" disabled={busy} className={buttonClass('primary', 'md')} onClick={() => finishMock('success')}>{t('mockSuccess')}</button>
          <button type="button" disabled={busy} className={buttonClass('outline', 'md')} onClick={() => finishMock('fail')}>{t('mockFail')}</button>
          <button type="button" disabled={busy} className={buttonClass('ghost', 'sm')} onClick={() => finishMock('close')}>{tc('back')}</button>
        </div>
      </div>
    </div>
  ) : null;

  return { pay, sheet };
}
