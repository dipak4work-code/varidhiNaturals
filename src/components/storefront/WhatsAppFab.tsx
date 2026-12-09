import { getTranslations } from 'next-intl/server';
import { Icon } from '@/components/ui/Icon';
import { getSetting } from '@/server/services/settings.service';

export const whatsappHref = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** Floating WhatsApp button; sits above the mobile bottom nav. */
export async function WhatsAppFab() {
  const [contact, t] = await Promise.all([getSetting('contact'), getTranslations('whatsapp')]);
  return (
    <a
      href={whatsappHref(contact.whatsappNumber, t('prefill'))}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('fab')}
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 inline-flex size-14 items-center justify-center rounded-full bg-[#1f7a3d] text-white shadow-lg shadow-ink/20 hover:bg-[#17632f] md:bottom-6 md:right-6"
    >
      <Icon name="whatsapp" size={30} />
    </a>
  );
}
