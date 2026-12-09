import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { OrderSummary } from '@/components/storefront/OrderSummary';
import { buttonClass } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import { displayMobile } from '@/lib/india';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import type { AddressSnapshot } from '@/server/services/invoice.service';
import { getOrderForCustomer } from '@/server/services/order.service';
import { getSettings } from '@/server/settings';
import { getOrderAccess } from '@/server/web-cookies';
import { PayNow } from './PayNow';
import { PurchaseTracker } from './PurchaseTracker';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/order/[number]'>): Promise<Metadata> {
  const { locale, number } = await params;
  const t = await getTranslations({ locale, namespace: 'order' });
  return { title: t('metaTitle', { number }), robots: { index: false, follow: false } };
}

export default async function OrderPage({ params, searchParams }: PageProps<'/[locale]/order/[number]'>) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  const order = await getOrderForCustomer(await getOrderAccess(), number);
  if (!order) notFound();
  const [t, all, { checkout }] = await Promise.all([getTranslations('order'), getMessages(), getSettings('checkout')]);
  const sp = await searchParams;
  const tc = await getTranslations('checkout');
  const addr = order.addressSnapshot as unknown as AddressSnapshot;
  const date = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(order.createdAt);

  const pending = order.status === 'PENDING_PAYMENT';
  const cancelled = order.status === 'CANCELLED';
  const title = pending ? t('pendingTitle') : cancelled ? t('cancelledTitle') : t('placedTitle');

  // Group combo component lines back under their combo for display.
  const groups = new Map<string, typeof order.items>();
  for (const i of order.items) {
    const k = i.comboGroup ?? i.id;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }

  return (
    <div className="container-page max-w-3xl py-8">
      <div className="flex items-start gap-3">
        {!pending && !cancelled ? <span className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-lime-500 text-leaf-950"><Icon name="check" /></span> : null}
        <div>
          <h1 className="text-3xl">{title}</h1>
          <p className="mt-1 text-ink-muted">{t('number')}: <strong className="text-ink">{order.number}</strong> · {t('placedOn', { date })}</p>
        </div>
      </div>

      {!pending && !cancelled ? (
        <PurchaseTracker
          event={{
            name: 'purchase', orderNumber: order.number, value: order.grandTotalPaise / 100,
            items: order.items.map((i) => ({ id: i.sku, name: i.nameEn, price: i.unitPricePaise / 100, quantity: i.qty })),
          }}
        />
      ) : null}
      {pending ? (
        <div className="mt-6 rounded-card border border-saffron-500 bg-saffron-500/10 p-5">
          {sp.payment === 'failed' ? <p role="alert" className="mb-2 font-semibold text-[#B00020]">{tc('paymentFailed')}</p> : null}
          {sp.payment === 'dismissed' ? <p role="alert" className="mb-2 font-semibold">{tc('paymentCancelled')}</p> : null}
          <p className="mb-4">{t('pendingBody', { minutes: checkout.pendingPaymentMinutes })}</p>
          <NextIntlClientProvider messages={{ common: all.common, errors: all.errors, checkout: all.checkout }}>
            <PayNow orderNumber={order.number} label={t('payNow', { amount: formatPaise(order.grandTotalPaise) })} />
          </NextIntlClientProvider>
        </div>
      ) : !cancelled ? (
        <p className="mt-6 rounded-card bg-cream-100 p-4">
          {order.paymentMethod === 'COD' ? (order.whatsappOptIn ? t('codNote') : t('codNoteNoWhatsapp')) : t('prepaidNote')}
        </p>
      ) : null}

      {!pending ? (
        <section className="mt-8" aria-labelledby="timeline-h">
          <h2 id="timeline-h" className="text-xl">{t('timeline')}</h2>
          {order.shipments[0]?.awb ? (
            <p className="mt-2">
              {t('trackingNumber', { awb: order.shipments[0].awb, courier: order.shipments[0].courier ?? '' })}
              {order.shipments[0].trackingUrl ? (
                <> · <a href={order.shipments[0].trackingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf-900 underline">{t('tracking')}</a></>
              ) : null}
            </p>
          ) : null}
          <ol className="mt-3 space-y-1 border-l-2 border-leaf-900/30 pl-4">
            {order.events.filter((e) => e.from !== e.to).map((e) => (
              <li key={e.id}><strong>{t(`status.${e.to}`)}</strong> <span className="text-ink-muted">· {new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(e.at)}</span></li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="mt-8" aria-labelledby="items-h">
        <h2 id="items-h" className="text-xl">{t('items')}</h2>
        <ul className="mt-3 divide-y divide-line rounded-card border border-line bg-paper">
          {[...groups.values()].map((lines) => {
            const first = lines[0]!;
            const total = lines.reduce((a, l) => a + l.lineTotalPaise, 0);
            return (
              <li key={first.id} className="flex justify-between gap-4 p-4">
                <div>
                  {first.combo ? (
                    <>
                      <p className="font-semibold">{tr(locale, first.combo.nameEn, first.combo.nameHi)}</p>
                      <p className="text-sm text-ink-muted">{lines.map((l) => `${tr(locale, l.nameEn, l.nameHi)} × ${l.qty}`).join(', ')}</p>
                    </>
                  ) : (
                    <p className="font-semibold">{tr(locale, first.nameEn, first.nameHi)} × {first.qty}</p>
                  )}
                </div>
                <p className="tabular-nums">{formatPaise(total)}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="addr-h" className="rounded-card border border-line bg-paper p-5">
          <h2 id="addr-h" className="text-lg">{t('deliverTo')}</h2>
          <address className="mt-2 not-italic leading-relaxed">
            <strong>{addr.name}</strong><br />
            {addr.line1}<br />
            {addr.line2 ? <>{addr.line2}<br /></> : null}
            {addr.landmark ? <>{addr.landmark}<br /></> : null}
            {addr.city} {addr.pincode}, {addr.state}<br />
            {displayMobile(addr.phone)}
          </address>
          <p className="mt-3 text-sm text-ink-muted">{t('paymentMethod')}: {t(`method.${order.paymentMethod}`)} · {t('statusLabel')}: {t(`status.${order.status}`)}</p>
          {order.giftMessage ? <p className="mt-3 text-sm"><strong>{t('giftMessage')}:</strong> {order.giftMessage}</p> : null}
        </section>
        <section aria-label={tc('summary')} className="rounded-card border border-line bg-paper p-5">
          <OrderSummary
            f={{
              subtotalPaise: order.subtotalPaise,
              discountPaise: order.discountPaise,
              deliveryFeePaise: order.deliveryFeePaise,
              codFeePaise: order.codFeePaise,
              grandTotalPaise: order.grandTotalPaise,
              couponCode: order.coupon?.code ?? null,
              gst: { taxablePaise: order.grandTotalPaise - order.taxTotalPaise, cgstPaise: order.cgstPaise, sgstPaise: order.sgstPaise, igstPaise: order.igstPaise, taxTotalPaise: order.taxTotalPaise, isInterState: order.isInterState },
            }}
          />
          {order.invoice ? (
            <a href={`/api/invoices/${order.number}`} className={buttonClass('outline', 'md', 'mt-4 w-full')} download>
              {t('downloadInvoice')}
            </a>
          ) : null}
        </section>
      </div>

      <p className="mt-8 text-ink-muted">{t('help')}</p>
      <Link href="/shop" className={buttonClass('primary', 'md', 'mt-4')}>{t('continueShopping')}</Link>
    </div>
  );
}
