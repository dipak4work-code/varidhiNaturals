import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Breadcrumbs } from '@/components/storefront/Breadcrumbs';
import { whatsappHref } from '@/components/storefront/WhatsAppFab';
import { buttonClass } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { Locale } from '@/i18n/routing';
import { alternatesFor } from '@/lib/seo/urls';
import { getSettings } from '@/server/services/settings.service';

export async function generateMetadata({ params }: PageProps<'/[locale]/contact'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  return { title: t('title'), description: t('metaDescription'), alternates: alternatesFor(locale as Locale, '/contact') };
}

export default async function ContactPage({ params }: PageProps<'/[locale]/contact'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tn, tw, { store, contact }] = await Promise.all([getTranslations('contact'), getTranslations('nav'), getTranslations('whatsapp'), getSettings('store', 'contact')]);
  const g = contact.grievanceOfficer;
  const rows: Array<{ icon: IconName; label: string; value: ReactNode }> = [
    { icon: 'phone', label: t('phone'), value: <a className="text-leaf-900 underline" href={`tel:${contact.customerCarePhone.replace(/\s/g, '')}`}>{contact.customerCarePhone}</a> },
    { icon: 'mail', label: t('email'), value: <a className="text-leaf-900 underline" href={`mailto:${contact.customerCareEmail}`}>{contact.customerCareEmail}</a> },
    { icon: 'book', label: t('hours'), value: locale === 'hi' ? contact.supportHours.hi : contact.supportHours.en },
    { icon: 'pin', label: t('address'), value: <>{store.legalName}<br />{store.addressLines.join(', ')}, {store.city} {store.pincode}, {store.state}</> },
    ...contact.offices.map((o) => ({
      icon: 'pin' as const,
      label: locale === 'hi' ? o.label.hi : o.label.en,
      value: <>{o.addressLines.join(', ')}, {o.city} {o.pincode}, {o.state}</>,
    })),
    { icon: 'shield', label: t('grievance'), value: `${g.name}, ${g.designation} · ${g.phone} · ${g.email}` },
  ];
  return (
    <>
      <Breadcrumbs locale={locale as Locale} items={[{ name: tn('breadcrumbHome'), href: '/' }, { name: tn('contact'), href: '/contact' }]} />
      <div className="container-page max-w-3xl pb-14 pt-3">
        <h1 className="text-3xl md:text-4xl">{t('title')}</h1>
        <p className="mt-2 text-lead text-ink-muted">{t('intro')}</p>
        <a href={whatsappHref(contact.whatsappNumber, tw('prefill'))} target="_blank" rel="noopener noreferrer" className={buttonClass('whatsapp', 'lg', 'mt-6')}>
          <Icon name="whatsapp" size={22} />
          {tw('orderOnWhatsapp')}
        </a>
        <dl className="mt-8 divide-y divide-line rounded-card border border-line bg-paper">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[22px_1fr] gap-x-4 p-5">
              <dt className="contents">
                <Icon name={r.icon} size={22} className="row-span-2 mt-0.5 text-earth-600" />
                <span className="font-semibold">{r.label}</span>
              </dt>
              <dd className="col-start-2 mt-0.5 text-ink-muted">{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
