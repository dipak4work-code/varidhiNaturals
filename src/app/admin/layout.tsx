import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '../globals.css';

export const metadata: Metadata = { title: 'Admin | Varidhi Naturals', robots: { index: false, follow: false } };

/** Separate root layout: /admin is English-only and not part of the storefront chrome. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-cream-100 font-sans text-ink">{children}</body>
    </html>
  );
}
