import 'server-only';
import { cache } from 'react';
import { db } from '../db';
import type { Prisma } from '@/generated/prisma/client';

/** Recipes and published reviews (public reads). */

const recipeInclude = {
  products: {
    include: {
      product: {
        include: {
          variants: { where: { isActive: true, deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { weightGrams: 'asc' }] },
          images: { where: { kind: 'FRONT' }, take: 1 },
          category: { select: { slug: true, nameEn: true, nameHi: true, tint: true } },
        },
      },
    },
  },
} satisfies Prisma.RecipeInclude;
export type RecipeData = Prisma.RecipeGetPayload<{ include: typeof recipeInclude }>;

export const listRecipes = cache(() =>
  db.recipe.findMany({ where: { isPublished: true, deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] }),
);

export const getRecipeBySlug = cache((slug: string) =>
  db.recipe.findFirst({ where: { slug, isPublished: true, deletedAt: null }, include: recipeInclude }),
);

export const listRecentReviews = cache((take = 6) =>
  db.review.findMany({
    where: { status: 'APPROVED', product: { deletedAt: null } },
    include: { product: { select: { slug: true, nameEn: true, nameHi: true } } },
    orderBy: { createdAt: 'desc' },
    take,
  }),
);

export function ratingSummary(reviews: Array<{ rating: number }>): { average: number; count: number } {
  if (reviews.length === 0) return { average: 0, count: 0 };
  return { average: reviews.reduce((a, r) => a + r.rating, 0) / reviews.length, count: reviews.length };
}
