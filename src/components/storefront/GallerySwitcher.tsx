'use client';

import { useEffect } from 'react';

/** Wires the server-rendered gallery thumbnails: shows the chosen slide and updates aria-pressed. */
export function GallerySwitcher({ rootId }: { rootId: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      const thumb = (e.target as Element).closest<HTMLElement>('[data-gallery-thumb]');
      if (!thumb || !root.contains(thumb)) return;
      const n = thumb.dataset.galleryThumb;
      root.querySelectorAll<HTMLElement>('[data-gallery-slide]').forEach((s) => (s.hidden = s.dataset.gallerySlide !== n));
      root.querySelectorAll<HTMLElement>('[data-gallery-thumb]').forEach((b) => b.setAttribute('aria-pressed', String(b === thumb)));
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [rootId]);
  return null;
}
