import type { CSSProperties } from 'react';
import { DEVICE_SIZES, IMAGE_QUALITY, IMAGE_SIZES } from '@/lib/image-config';

/**
 * Server-rendered responsive <img> using Next's image optimizer (/_next/image), without shipping next/image's client
 * component. Turbopack duplicated that component into every page chunk group (~5.5 KB gzip each), which pushed the
 * product page over its 170 KB JS budget. Same output as next/image: srcset + sizes, lazy by default,
 * `priority` → eager + fetchpriority=high, `fill` → absolutely positioned in a relative parent.
 * SVGs are served as-is (the optimizer does not process them).
 */
type Props = {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
} & ({ fill: true; width?: never; height?: never } | { fill?: false; width: number; height: number });

const ALL = [...IMAGE_SIZES, ...DEVICE_SIZES].sort((a, b) => a - b);
const optimised = (src: string, w: number) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${IMAGE_QUALITY}`;
const nearestAllowed = (w: number) => ALL.find((s) => s >= w) ?? ALL.at(-1)!;

export function imgSrcSet(src: string, opts: { sizes?: string; width?: number }): { src: string; srcSet?: string } {
  if (/\.svg($|\?)/i.test(src)) return { src };
  if (opts.sizes) return { src: optimised(src, ALL.at(-1)!), srcSet: ALL.map((w) => `${optimised(src, w)} ${w}w`).join(', ') };
  const one = nearestAllowed(opts.width ?? DEVICE_SIZES[0]!);
  const two = nearestAllowed((opts.width ?? DEVICE_SIZES[0]!) * 2);
  return { src: optimised(src, two), srcSet: `${optimised(src, one)} 1x, ${optimised(src, two)} 2x` };
}

const FILL: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

export function Img({ src, alt, className, sizes, priority, ...rest }: Props) {
  const { src: url, srcSet } = imgSrcSet(src, { sizes, width: rest.fill ? undefined : rest.width });
  return (
    // eslint-disable-next-line @next/next/no-img-element -- deliberate: see the comment above
    <img
      src={url}
      srcSet={srcSet}
      sizes={srcSet && sizes ? sizes : undefined}
      alt={alt}
      className={className}
      width={rest.fill ? undefined : rest.width}
      height={rest.fill ? undefined : rest.height}
      style={rest.fill ? FILL : undefined}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
    />
  );
}
