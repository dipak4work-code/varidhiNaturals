import { useTranslations } from 'next-intl';
import { formatPaise } from '@/lib/money';

export interface SummaryFigures {
  subtotalPaise: number;
  discountPaise: number;
  /** null = not known yet (no pincode) */
  deliveryFeePaise: number | null;
  codFeePaise: number;
  grandTotalPaise: number;
  gst?: { taxablePaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number; taxTotalPaise: number; isInterState: boolean } | null;
  couponCode?: string | null;
}

/** Totals block shared by cart, checkout and order pages. Works in server and client components. */
/** `deliveryPendingLabel` replaces "Calculated at checkout" when delivery is not known yet (e.g. WhatsApp ordering). */
export function OrderSummary({ f, className, deliveryPendingLabel }: { f: SummaryFigures; className?: string; deliveryPendingLabel?: string }) {
  const t = useTranslations('cart');
  const tc = useTranslations('checkout');
  const row = (label: string, value: string, strong = false) => (
    <div className={strong ? 'flex justify-between border-t border-line pt-3 text-lg font-bold' : 'flex justify-between'}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
  return (
    <div className={className}>
      <dl className="space-y-2 text-base">
        {row(t('subtotal'), formatPaise(f.subtotalPaise))}
        {f.discountPaise > 0 ? row(f.couponCode ? `${t('discount')} (${f.couponCode})` : t('discount'), `−${formatPaise(f.discountPaise)}`) : null}
        {row(t('delivery'), f.deliveryFeePaise === null ? (deliveryPendingLabel ?? t('deliveryAtCheckout')) : f.deliveryFeePaise === 0 ? t('deliveryFree') : formatPaise(f.deliveryFeePaise))}
        {f.codFeePaise > 0 ? row(t('codFee'), formatPaise(f.codFeePaise)) : null}
        {row(t('total'), formatPaise(f.grandTotalPaise), true)}
      </dl>
      {f.gst ? (
        <details className="mt-3 text-sm text-ink-muted">
          <summary className="cursor-pointer">{tc('gstBreakup')}: {formatPaise(f.gst.taxTotalPaise)}</summary>
          <dl className="mt-2 space-y-1">
            <div className="flex justify-between"><dt>{tc('taxable')}</dt><dd className="tabular-nums">{formatPaise(f.gst.taxablePaise)}</dd></div>
            {f.gst.isInterState ? (
              <div className="flex justify-between"><dt>{tc('igst')}</dt><dd className="tabular-nums">{formatPaise(f.gst.igstPaise)}</dd></div>
            ) : (
              <>
                <div className="flex justify-between"><dt>{tc('cgst')}</dt><dd className="tabular-nums">{formatPaise(f.gst.cgstPaise)}</dd></div>
                <div className="flex justify-between"><dt>{tc('sgst')}</dt><dd className="tabular-nums">{formatPaise(f.gst.sgstPaise)}</dd></div>
              </>
            )}
          </dl>
        </details>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">{t('inclGstNote')}</p>
      )}
    </div>
  );
}

/** "Add ₹80 more for free delivery" progress bar. */
export function FreeDeliveryBar({ remainingPaise, thresholdPaise, local }: { remainingPaise: number; thresholdPaise: number; local: boolean }) {
  const t = useTranslations('cart');
  const pct = Math.min(100, Math.round(((thresholdPaise - remainingPaise) / thresholdPaise) * 100));
  const message = remainingPaise > 0 ? t('freeDeliveryProgress', { amount: formatPaise(remainingPaise) }) : t('freeDeliveryUnlocked');
  return (
    <div className="rounded-card border border-line bg-cream-100 p-4">
      <p className="font-semibold text-leaf-900">{message}</p>
      <div className="mt-2 h-2.5 overflow-hidden rounded-pill bg-paper" role="progressbar" aria-label={message} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full rounded-pill bg-leaf-900 transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      {!local ? <p className="mt-2 text-sm text-ink-muted">{t('freeDeliveryLocalNote')}</p> : null}
    </div>
  );
}
