import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { CookieSettingsButton } from './CookieSettingsButton';
import { getSettings } from '@/server/services/settings.service';
import { onlineCheckoutOn } from '@/server/ordering-mode';

/**
 * Footer carries the legally required seller details (Consumer Protection (E-Commerce) Rules):
 * legal name, address, GSTIN, FSSAI licence, customer care and grievance officer — all from settings.
 */
export async function Footer() {
  const [{ store, contact, features }, t, tp, tn, locale] = await Promise.all([
    getSettings('store', 'contact', 'features'),
    getTranslations('footer'),
    getTranslations('policies'),
    getTranslations('nav'),
    getLocale(),
  ]);
  const policies = ['shipping', 'returns', 'privacy', 'terms', 'grievance'] as const;
  const g = contact.grievanceOfficer;

  return (
    <footer className="bg-leaf-950 text-paper/90">
      <div className="container-page grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-heading text-xl font-bold text-paper">{store.brandName}</p>
          <p className="mt-3 text-[0.95rem] leading-relaxed">
            {t('soldBy')}: <strong className="text-paper">{store.legalName}</strong>
            <br />
            {store.addressLines.join(', ')}, {store.city} {store.pincode}, {store.state}
          </p>
          {contact.offices.map((o) => (
            <p key={o.pincode + o.addressLines[0]} className="mt-2 text-[0.95rem] leading-relaxed">
              <strong className="text-paper">{locale === 'hi' ? o.label.hi : o.label.en}:</strong> {o.addressLines.join(', ')}, {o.city} {o.pincode}, {o.state}
            </p>
          ))}
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[0.95rem]">
            <dt>{t('fssai')}</dt>
            <dd className="font-semibold text-lime-500">{store.fssaiLicence}</dd>
            <dt>{t('gstin')}</dt>
            <dd className="font-semibold text-paper">{store.gstin}</dd>
          </dl>
        </div>

        <div>
          <h2 className="font-heading text-base font-semibold text-paper">{t('shop')}</h2>
          <ul className="mt-3 space-y-2 text-[0.95rem]">
            <li><Link className="hover:text-lime-500" href="/shop">{tn('shop')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/combos">{tn('combos')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/recipes">{tn('recipes')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/bulk-orders">{tn('bulk')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/our-story">{tn('ourStory')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/track">{tn('track')}</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="font-heading text-base font-semibold text-paper">{t('policies')}</h2>
          <ul className="mt-3 space-y-2 text-[0.95rem]">
            {policies.map((p) => (
              <li key={p}><Link className="hover:text-lime-500" href={`/policies/${p}`}>{tp(p)}</Link></li>
            ))}
            <li><Link className="hover:text-lime-500" href="/faq">{tp('faq')}</Link></li>
            <li><Link className="hover:text-lime-500" href="/contact">{tn('contact')}</Link></li>
            <li><CookieSettingsButton label={t('cookieSettings')} /></li>
          </ul>
        </div>

        <div className="grid gap-6 border-t border-paper/15 pt-8 text-[0.95rem] md:col-span-4 md:grid-cols-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-paper">{t('customerCare')}</h2>
            <p className="mt-2">
              <a className="hover:text-lime-500" href={`tel:${contact.customerCarePhone.replace(/\s/g, '')}`}>{contact.customerCarePhone}</a>
              <br />
              <a className="hover:text-lime-500" href={`mailto:${contact.customerCareEmail}`}>{contact.customerCareEmail}</a>
              <br />
              {locale === 'hi' ? contact.supportHours.hi : contact.supportHours.en}
            </p>
          </div>
          <div>
            <h2 className="font-heading text-base font-semibold text-paper">{t('grievanceOfficer')}</h2>
            <p className="mt-2">
              {g.name}, {g.designation}
              <br />
              {g.phone} · {g.email}
            </p>
          </div>
          <div>
            <h2 className="font-heading text-base font-semibold text-paper">{t('weAccept')}</h2>
            <p className="mt-2">{onlineCheckoutOn(features) ? t('paymentMethods') : t('paymentOffline')}</p>
          </div>
          {contact.isPlaceholder ? <p className="text-sm text-paper/70 md:col-span-3">{t('placeholderNotice')}</p> : null}
        </div>
      </div>
      <div className="border-t border-paper/15">
        <p className="container-page py-4 text-sm text-paper/75">{t('rights', { year: new Date().getFullYear() })}</p>
      </div>
    </footer>
  );
}
