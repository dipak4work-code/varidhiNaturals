import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { DEVICE_SIZES, IMAGE_QUALITY, IMAGE_SIZES } from './src/lib/image-config';
import { nextHeaderRules } from './src/lib/security-headers';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const dev = process.env.NODE_ENV !== 'production';
// Product images come from R2 in production (S3_PUBLIC_BASE_URL).
const imageOrigins = process.env.S3_PUBLIC_BASE_URL ? [new URL(process.env.S3_PUBLIC_BASE_URL).origin] : [];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Docker image (see Dockerfile) uses the self-contained server; Vercel ignores this.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: DEVICE_SIZES,
    imageSizes: IMAGE_SIZES,
    qualities: [IMAGE_QUALITY],
  },
  // Prisma's pg adapter sharp and react-pdf must stay server-side Node modules.
  serverExternalPackages: ['pg', 'sharp', '@react-pdf/renderer'],
  async headers() {
    return nextHeaderRules({ dev, imageOrigins });
  },
};

export default withNextIntl(nextConfig);
