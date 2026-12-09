/**
 * `pnpm assets`
 *
 * 1. Always (re)writes neutral SVG placeholders for every product (front + back label), combo and recipe
 *    into public/images/, so the site renders before real photography exists.
 * 2. If ./assets-input/ exists, processes real images with sharp:
 *      assets-input/logo-app-icon.png                → header logo, stacked logo, leaf mark, favicon, apple icon
 *                                                      (scripts/process-logo.ts; crop boxes fit the owner's artwork)
 *      assets-input/<product-slug>[-front|-back|-texture|-in-use|-in-hand].(jpg|png|webp)
 *                                                    → public/images/products/<name>-{400,800,1200}.{webp,avif}
 *    e.g. jaggery-powder-front.jpg, desi-khand-back.jpg. A bare "<slug>.jpg" is treated as the front shot.
 *      assets-input/combo-<combo-slug>.(jpg|png|webp)  → public/images/combos/<slug>-{400,800,1200}.{webp,avif} (3:2 photos)
 *    After processing, point ProductImage.url at "/images/products/<name>-800.webp" (Prisma Studio, or Phase 2 admin).
 *
 * NOTE: the Desi Khand pack photo shows the old misprint "Desi Khara" — use as placeholder only (docs/COMPLIANCE.md).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join, basename } from 'node:path';
import sharp from 'sharp';
import { combos, products } from '../prisma/seed-data/catalog';
import { processLogo } from './process-logo';
import { recipes } from '../prisma/seed-data/content';

const ROOT = process.cwd();
const OUT = join(ROOT, 'public', 'images');
const INPUT = join(ROOT, 'assets-input');
const WIDTHS = [400, 800, 1200] as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Splits a name into at most 3 lines of ~14 chars for the placeholder label. */
function lines(text: string, max = 14): string[] {
  const out: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = out[out.length - 1];
    if (last && (last + ' ' + word).length <= max) out[out.length - 1] = last + ' ' + word;
    else out.push(word);
  }
  return out.slice(0, 3);
}

function packSvg(title: string, sub: string, variant: 'front' | 'back'): string {
  const label = lines(title)
    .map((l, i) => `<text x="160" y="${215 + i * 30}" text-anchor="middle" font-family="Poppins, Arial, sans-serif" font-weight="700" font-size="25" fill="#1F4D0B">${esc(l)}</text>`)
    .join('');
  const body =
    variant === 'front'
      ? `<path d="M60 360V170a100 100 0 0 1 100-100v290Z" fill="#B9DA03"/><path d="M160 70a100 100 0 0 1 100 100v190H160Z" fill="#FB7D02"/>
         <rect x="70" y="170" width="180" height="${lines(title).length * 30 + 40}" rx="14" fill="#FFFDF9" opacity=".95"/>${label}`
      : `<rect x="62" y="80" width="196" height="290" rx="10" fill="#FFFDF9"/>
         ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="80" y="${110 + i * 26}" width="${i % 3 === 2 ? 110 : 160}" height="9" rx="4" fill="#E8DCCF"/>`).join('')}
         <text x="160" y="345" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#6B5A45">Back label (placeholder)</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400" width="320" height="400">
  <title>${esc(title)}${variant === 'back' ? ' back label' : ''} (placeholder)</title>
  <rect x="40" y="30" width="240" height="355" rx="26" fill="#F7EFE8" stroke="#E8DCCF" stroke-width="3"/>
  <rect x="100" y="16" width="120" height="26" rx="8" fill="#895B38"/>
  ${body}
  <text x="160" y="${variant === 'front' ? 392 : 395}" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#6B5A45">${esc(sub)}</text>
</svg>`;
}

function writePlaceholders() {
  for (const dir of ['products', 'combos', 'recipes']) mkdirSync(join(OUT, dir), { recursive: true });
  for (const p of products) {
    const size = p.variants.map((v) => v.label).join(' / ') || 'Coming soon';
    writeFileSync(join(OUT, 'products', `${p.slug}-front.svg`), packSvg(p.nameEn.split(',')[0]!, size, 'front'));
    writeFileSync(join(OUT, 'products', `${p.slug}-back.svg`), packSvg(p.nameEn.split(',')[0]!, size, 'back'));
  }
  for (const c of combos) writeFileSync(join(OUT, 'combos', `${c.slug}.svg`), packSvg(c.nameEn.split('/')[0]!.trim(), 'Combo', 'front'));
  for (const r of recipes) writeFileSync(join(OUT, 'recipes', `${r.slug}.svg`), packSvg(r.titleEn, 'Recipe', 'front'));
  console.log(`placeholders: ${products.length * 2 + combos.length + recipes.length} SVGs`);
}

async function processInput() {
  if (!existsSync(INPUT)) {
    console.log('assets-input/ not found: skipping real image processing');
    return;
  }
  const files = readdirSync(INPUT).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  for (const file of files) {
    const src = join(INPUT, file);
    const name = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    if (name === 'logo-app-icon') {
      const { width, height } = await processLogo(src, OUT, join(ROOT, 'src', 'app'));
      console.log(`logo: ${file} → images/logo.{png,webp} (${width}×${height}), logo-stacked.png, logo-mark.png, app/icon.png, app/apple-icon.png`);
      continue;
    }
    if (name.startsWith('logo')) continue;
    if (name.startsWith('combo-')) {
      const slug = name.slice('combo-'.length);
      for (const w of WIDTHS) {
        const img = sharp(src).rotate().resize({ width: w, withoutEnlargement: true });
        await img.clone().webp({ quality: 80 }).toFile(join(OUT, 'combos', `${slug}-${w}.webp`));
        await img.clone().avif({ quality: 55 }).toFile(join(OUT, 'combos', `${slug}-${w}.avif`));
      }
      console.log(`combo: ${file} → combos/${slug}-{${WIDTHS.join(',')}}.{webp,avif}`);
      continue;
    }
    const outName = /-(front|back|texture|in-use|in-hand)$/.test(name) ? name : `${name}-front`;
    for (const w of WIDTHS) {
      const img = sharp(src).rotate().resize({ width: w, withoutEnlargement: true });
      await img.clone().webp({ quality: 80 }).toFile(join(OUT, 'products', `${outName}-${w}.webp`));
      await img.clone().avif({ quality: 55 }).toFile(join(OUT, 'products', `${outName}-${w}.avif`));
    }
    console.log(`product: ${file} → products/${outName}-{${WIDTHS.join(',')}}.{webp,avif}`);
  }
}

async function main() {
  writePlaceholders();
  await processInput();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
