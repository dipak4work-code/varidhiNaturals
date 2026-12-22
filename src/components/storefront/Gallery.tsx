import { Img } from '@/components/ui/Img';
import { getTranslations } from 'next-intl/server';
import { cn } from '@/components/ui/cn';
import { GallerySwitcher } from './GallerySwitcher';

export interface GalleryImage {
  url: string;
  alt: string;
  kind: 'FRONT' | 'BACK_LABEL' | 'TEXTURE' | 'IN_USE' | 'IN_HAND';
  /** Overrides the kind caption, e.g. a pack size ("500 ml"). */
  label?: string | null;
}

const KIND_KEY = { FRONT: 'front', BACK_LABEL: 'backLabel', TEXTURE: 'texture', IN_USE: 'inUse', IN_HAND: 'inHand' } as const;

/**
 * Main image + labelled thumbnails (front, back label, texture, in use, in hand). Server-rendered so the main (LCP)
 * image is in the HTML and no image code ships twice; GallerySwitcher adds the thumbnail clicks (a few hundred bytes).
 */
export async function Gallery({ id, images, tinted }: { id: string; images: GalleryImage[]; tinted?: boolean }) {
  const t = await getTranslations('product');
  if (!images.length) return null;
  return (
    <div id={id}>
      <div className={cn('relative aspect-square overflow-hidden rounded-card', tinted ? 'bg-salt-pink/60' : 'bg-paper')}>
        {images.map((img, i) => (
          <div key={img.url} data-gallery-slide={i} hidden={i !== 0} className="absolute inset-0">
            <Img src={img.url} alt={img.alt} fill priority={i === 0} sizes="(min-width: 768px) 45vw, 100vw" className="object-contain p-6" />
          </div>
        ))}
      </div>
      {images.length > 1 ? (
        <ul aria-label={t('gallery')} className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <li key={img.url}>
              <button
                type="button"
                data-gallery-thumb={i}
                aria-pressed={i === 0}
                aria-label={`${img.label ?? t(KIND_KEY[img.kind])}: ${t('photoOf', { index: i + 1, total: images.length })}`}
                className="relative block size-20 overflow-hidden rounded-xl border-2 border-line bg-paper aria-pressed:border-leaf-900"
              >
                <Img src={img.url} alt="" fill sizes="80px" className="object-contain p-1.5" />
              </button>
              <span className="mt-1 block text-center text-xs text-ink-muted">{img.label ?? t(KIND_KEY[img.kind])}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {images.length > 1 ? <GallerySwitcher rootId={id} /> : null}
    </div>
  );
}
