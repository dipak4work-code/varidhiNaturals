import 'server-only';
import { cache } from 'react';
import { db } from '../db';
import { getSetting } from '../settings';

export const getOfferStrip = cache(async () => {
  const s = await getSetting('offerStrip');
  return s.isActive ? s.messages : [];
});

export const getBanners = cache(async (placement: string, now = new Date()) =>
  db.banner.findMany({
    where: {
      placement,
      isActive: true,
      deletedAt: null,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { sortOrder: 'asc' },
  }),
);

export const getHomeSections = cache(() =>
  db.homeSection.findMany({ where: { isVisible: true }, orderBy: { sortOrder: 'asc' } }),
);

export const getPage = cache((slug: string) => db.page.findUnique({ where: { slug } }));

export const listPolicyPages = cache(() =>
  db.page.findMany({ select: { slug: true, titleEn: true, titleHi: true }, orderBy: { slug: 'asc' } }),
);
