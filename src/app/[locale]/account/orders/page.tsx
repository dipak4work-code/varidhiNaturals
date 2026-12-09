import { getTranslations, setRequestLocale } from 'next-intl/server';
import { buttonClass } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { tr } from '@/lib/i18n-fields';
import { formatPaise } from '@/lib/money';
import { getActor } from '@/server/auth';
import { listOrdersForUser } from '@/server/services/order.service';
import { ReorderButton } from '../AccountClient';

export default async function OrdersPage({ params }: PageProps<'/[locale]/account/orders'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, to] = await Promise.all([getTranslations('account'), getTranslations('order')]);
  const orders = await listOrdersForUser(await getActor(), { take: 50 });
  const fmt = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  if (!orders.length) {
    return (
      <div>
        <p className="text-lg text-ink-muted">{t('noOrders')}</p>
        <Link href="/shop" className={buttonClass('primary', 'md', 'mt-4')}>{to('continueShopping')}</Link>
      </div>
    );
  }
  return (
    <ul className="space-y-4">
      {orders.map((o) => {
        // Combo component lines collapse to the combo name.
        const names: string[] = [];
        const seen = new Set<string>();
        for (const i of o.items) {
          const key = i.comboGroup ?? `${i.nameEn}${names.length}`;
          if (seen.has(key)) continue;
          seen.add(key);
          names.push(i.combo ? tr(locale, i.combo.nameEn, i.combo.nameHi) : `${tr(locale, i.nameEn, i.nameHi)} × ${i.qty}`);
        }
        const ship = o.shipments[0];
        return (
          <li key={o.id} className="rounded-card border border-line bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-heading font-semibold">{o.number}</p>
                <p className="text-sm text-ink-muted">{t('orderPlaced', { date: fmt.format(o.createdAt) })}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold">{formatPaise(o.grandTotalPaise)}</p>
                <p className="text-sm font-semibold text-leaf-900">{to(`status.${o.status}`)}</p>
              </div>
            </div>
            <p className="mt-2 text-[0.95rem]">
              {names.slice(0, 3).join(', ')}
              {names.length > 3 ? ` ${t('moreItems', { count: names.length - 3 })}` : ''}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href={`/order/${o.number}`} className={buttonClass('outline', 'sm')}>{t('viewOrder')}</Link>
              {o.invoice ? <a href={`/api/invoices/${o.number}`} className={buttonClass('ghost', 'sm')} download>{t('invoice')}</a> : null}
              {ship?.trackingUrl ? <a href={ship.trackingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('ghost', 'sm')}>{t('trackShipment')}</a> : null}
              {o.status !== 'PENDING_PAYMENT' ? <ReorderButton orderNumber={o.number} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
