/**
 * Brand logo: leaf mark + "varidhi NATURALS" wordmark, cut from the owner's artwork by scripts/process-logo.ts
 * (public/images/logo.webp, 550×160, transparent). Plain <img>: it is small, static and above the fold.
 */
/** `decorative` hides it from assistive tech when the surrounding link already names it. */
export function Logo({ className, decorative }: { className?: string; decorative?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static asset, no optimizer needed
    <img src="/images/logo.webp" width={550} height={160} alt={decorative ? '' : 'Varidhi Naturals'} className={className} decoding="async" />
  );
}
