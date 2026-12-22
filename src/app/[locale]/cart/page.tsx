import type { Metadata } from 'next';
import { Img } from '@/components/ui/Img';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { FreeDeliveryBar, OrderSummary } from '@/components/storefront/OrderSummary';
import { ProductGrid } from '@/components/storefront/ProductCard';
import { buttonClass } from '@/components/ui/Button';
import { Price } from '@/components/ui/Price';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import { getCartView } from '@/server/services/cart.service';
import { listUpsellProducts } from '@/server/services/catalog.service';
import { getSettings } from '@/server/settings';
import { getCartOwner } from '@/server/web-cookies';
import { onlineCheckoutOn } from '@/server/ordering-mode';
import { whatsappHref } from '@/components/storefront/WhatsAppFab';
import { Icon } from '@/components/ui/Icon';
import { whatsappOrderText } from '@/lib/whatsapp-order';
import { CouponForm, QtyControls } from './CartControls';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/cart'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cart' });
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default async function CartPage({ params }: PageProps<'/[locale]/cart'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, all] = await Promise.all([getTranslations('cart'), getMessages()]);
  const { owner } = await getCartOwner();
  const [view, { checkout, features, contact }] = await Promise.all([getCartView(owner), getSettings('checkout', 'features', 'contact')]);
  const messages = { common: all.common, errors: all.errors, cart: all.cart, checkout: all.checkout };

  if (view.lines.length === 0) {
    return (
      <div className="container-page py-12 text-center">
        <h1 className="text-3xl">{t('title')}</h1>
        <p className="mt-3 text-lg text-ink-muted">{t('empty')}</p>
        <Link href="/shop" className={buttonClass('primary', 'lg', 'mt-6')}>{t('emptyCta')}</Link>
      </div>
    );
  }

  const upsell = await listUpsellProducts(view.lines.map((l) => l.productId).filter((x): x is string => !!x), 4);
  const totals = view.totals;
  const online = onlineCheckoutOn(features);

  // Online checkout off (owner, 2026-12-09): the cart is sent to WhatsApp and payment is taken offline.
  const waOrderHref =
    !online && totals
      ? whatsappHref(
          contact.whatsappNumber,
          whatsappOrderText({
            lines: view.lines.map((l) => ({ name: tr(locale, l.nameEn, l.nameHi), label: l.label, qty: l.qty, lineTotalPaise: l.lineTotalPaise })),
            subtotalPaise: totals.subtotalPaise,
            discountPaise: totals.discountPaise,
            couponCode: view.coupon?.applied ? view.coupon.code : null,
            deliveryFeePaise: view.pincode ? totals.deliveryFeePaise : null,
            totalPaise: view.pincode ? totals.grandTotalPaise : totals.discountedSubtotalPaise,
            pincode: view.pincode,
            labels: {
              intro: t('wa.intro'), subtotal: t('wa.subtotal'), coupon: t('wa.coupon'), delivery: t('wa.delivery'), deliveryFree: t('wa.deliveryFree'),
              deliveryToConfirm: t('wa.deliveryToConfirm'), total: t('wa.total'), pincode: t('wa.pincode'), outro: t('wa.outro'),
            },
          }),
        )
      : null;

  return (
    <NextIntlClientProvider messages={messages}>
      <div className="container-page py-8">
        <h1 className="text-3xl">{t('title')}</h1>
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
          <section aria-label={t('title')}>
            {totals ? (
              <FreeDeliveryBar remainingPaise={totals.freeDelivery.remainingPaise} thresholdPaise={totals.freeDelivery.thresholdPaise} local={view.deliveryType === 'LOCAL'} />
            ) : null}
            <ul className="mt-4 divide-y divide-line rounded-card border border-line bg-paper">
              {view.lines.map((l) => {
                const name = tr(locale, l.nameEn, l.nameHi);
                return (
                  <li key={l.id} className="flex gap-4 p-4">
                    <Link href={l.href} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-cream-100" tabIndex={-1} aria-hidden="true">
                      {l.image ? <Img src={l.image.url} alt="" fill sizes="80px" className="object-contain p-1.5" /> : null}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="font-heading text-base leading-snug">
                            <Link href={l.href} className="hover:underline">{name}</Link>
                          </h2>
                          {l.label ? <p className="text-ink-muted">{l.label}</p> : null}
                          {l.comboItems.length ? (
                            <p className="text-sm text-ink-muted">
                              {t('comboContains', { items: l.comboItems.map((c) => `${tr(locale, c.nameEn, c.nameHi)} ${c.label}${c.qty > 1 ? ` ×${c.qty}` : ''}`).join(', ') })}
                            </p>
                          ) : null}
                          {l.isGiftBox ? <p className="text-sm text-earth-600">{t('giftBoxNote')}</p> : null}
                        </div>
                        <Price pricePaise={l.lineTotalPaise} mrpPaise={l.mrpPaise * l.qty} />
                      </div>
                      <div className="mt-2">
                        <QtyControls itemId={l.id} qty={l.qty} name={name} max={l.issue?.kind === 'LIMITED' ? l.issue.available : checkout.maxQtyPerLine} />
                      </div>
                      {l.issue ? (
                        <p role="alert" className="mt-2 text-sm font-semibold text-[#B00020]">
                          {l.issue.kind === 'LIMITED' ? t('issue.LIMITED', { available: l.issue.available }) : t(`issue.${l.issue.kind}`)}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link href="/shop" className="mt-4 inline-flex min-h-11 items-center font-semibold text-leaf-900 underline underline-offset-2">
              {t('continueShopping')}
            </Link>
          </section>

          <aside className="h-fit space-y-5 rounded-card border border-line bg-paper p-5 lg:sticky lg:top-24">
            <CouponForm applied={view.coupon?.applied ? { code: view.coupon.code, discountPaise: view.coupon.discountPaise } : null} />
            {view.coupon && !view.coupon.applied ? (
              <p className="text-sm text-[#B00020]">{t(`couponRejected.${view.coupon.rejection ?? 'NOT_FOUND'}`, { amount: formatPaise(view.coupon.minOrderPaise ?? 0) })}</p>
            ) : null}
            {totals ? (
              <OrderSummary
                f={{
                  subtotalPaise: totals.subtotalPaise,
                  discountPaise: totals.discountPaise,
                  deliveryFeePaise: view.pincode ? totals.deliveryFeePaise : null,
                  codFeePaise: 0,
                  grandTotalPaise: view.pincode ? totals.grandTotalPaise : totals.discountedSubtotalPaise,
                  couponCode: view.coupon?.applied ? view.coupon.code : null,
                }}
                deliveryPendingLabel={online ? undefined : t('deliveryOnWhatsApp')}
              />
            ) : null}
            {view.hasIssues ? <p role="alert" className="text-sm font-semibold text-[#B00020]">{t('fixIssues')}</p> : null}
            {view.hasIssues || !totals ? (
              <span aria-disabled="true" className={buttonClass(online ? 'primary' : 'whatsapp', 'lg', 'w-full opacity-60')}>
                {online ? t('checkout') : t('whatsappOrder')}
              </span>
            ) : waOrderHref ? (
              <>
                <a href={waOrderHref} target="_blank" rel="noopener noreferrer" className={buttonClass('whatsapp', 'lg', 'w-full')}>
                  <Icon name="whatsapp" size={22} />
                  {t('whatsappOrder')}
                </a>
                <p className="text-sm text-ink-muted">{t('whatsappOrderNote')}</p>
              </>
            ) : (
              <Link href="/checkout" className={buttonClass('primary', 'lg', 'w-full')}>{t('checkout')}</Link>
            )}
          </aside>
        </div>

        {upsell.length ? (
          <section className="mt-12" aria-labelledby="upsell">
            <h2 id="upsell" className="text-2xl">{t('upsellTitle')}</h2>
            <div className="mt-4"><ProductGrid products={upsell} /></div>
          </section>
        ) : null}
      </div>
    </NextIntlClientProvider>
  );
}
