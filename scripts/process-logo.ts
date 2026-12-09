/**
 * Builds the site logo and icons from the owner's square app-icon artwork (assets-input/logo-app-icon.png, 1254×1254:
 * leaf above the "varidhi NATURALS" wordmark inside a rounded green border). Called by scripts/process-assets.ts.
 *
 *   public/images/logo.png|webp          horizontal lockup (leaf | wordmark), transparent, for the header
 *   public/images/logo-stacked.png       original stacked layout without the border, transparent
 *   public/images/logo-mark.png          leaf only, transparent
 *   src/app/icon.png                     favicon (leaf mark, 64×64)
 *   src/app/apple-icon.png               home-screen icon (the full square artwork, 180×180)
 *
 * The crop boxes below are tied to that artwork. The leaf's tip touches the dot of the "i" in "varidhi", so pixels in
 * the overlap are split by the leaf's lower edge and by colour: the leaf is a lighter green than the wordmark.
 */
import { join } from 'node:path';
import sharp, { type Sharp } from 'sharp';

type Box = { left: number; top: number; width: number; height: number };
type Raw = { data: Buffer; width: number; height: number };

const LEAF: Box = { left: 455, top: 205, width: 345, height: 380 };
const WORDMARK: Box = { left: 110, top: 508, width: 1035, height: 372 }; // "dh" ascenders start at y≈517
const STACKED: Box = { left: 110, top: 205, width: 1035, height: 795 };

/** dG/dB of a colour's distance from white: ~0.48 for the leaf green, ~0.74 for the dark wordmark green. */
const greenRatio = (g: number, b: number) => (255 - b > 6 ? (255 - g) / (255 - b) : null);
/** Lower edge of the leaf (a shallow V whose tip, at x≈626 y≈572, sits just left of the dot of the "i"). */
const leafBottom = (x: number) => (x < 626 ? 572 - (626 - x) * 0.485 : 572 - (x - 626) * 0.61);

/** Leaf crop: drop the "i" dot (below the leaf's edge, or dark green near it). */
const notLeaf = (x: number, y: number, r: number, g: number, b: number) => {
  if (y > leafBottom(x) + 2) return true;
  const k = greenRatio(g, b);
  return y >= 535 && k !== null && k >= 0.6;
};
/** Wordmark crop: drop the leaf (above its edge left of the "dh" ascenders, or light green above the bar). */
const notWordmark = (x: number, y: number, r: number, g: number, b: number) => {
  if (x < 760 && y <= leafBottom(x) + 1) return true;
  const k = greenRatio(g, b);
  return y < 592 && x < 770 && k !== null && k < 0.6;
};

type Erase = (x: number, y: number, r: number, g: number, b: number) => boolean;

async function crop(src: string, box: Box, erase?: Erase): Promise<Raw> {
  const { data, info } = await sharp(src).removeAlpha().extract(box).raw().toBuffer({ resolveWithObject: true });
  if (erase) {
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 3;
        if (erase(x + box.left, y + box.top, data[i]!, data[i + 1]!, data[i + 2]!)) data[i] = data[i + 1] = data[i + 2] = 255;
      }
    }
  }
  return { data, width: info.width, height: info.height };
}

/** White → transparent, un-blending anti-aliased edges so they look right on any background. */
async function toTransparent({ data, width, height }: Raw): Promise<Sharp> {
  const out = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    const [r, g, b] = [data[p * 3]!, data[p * 3 + 1]!, data[p * 3 + 2]!];
    const d = Math.max(255 - r, 255 - g, 255 - b);
    const a = Math.min(1, Math.max(0, (d - 4) / 251)); // the artwork's "white" is 253–254
    out[p * 4 + 3] = Math.round(a * 255);
    if (a > 0) {
      out[p * 4] = Math.round(Math.max(0, 255 - (255 - r) / a));
      out[p * 4 + 1] = Math.round(Math.max(0, 255 - (255 - g) / a));
      out[p * 4 + 2] = Math.round(Math.max(0, 255 - (255 - b) / a));
    }
  }
  // Trim the transparent margin.
  const trimmed = await sharp(out, { raw: { width, height, channels: 4 } }).trim({ threshold: 1 }).png().toBuffer();
  return sharp(trimmed);
}

export async function processLogo(src: string, publicImages: string, appDir: string) {
  const leaf = await (await toTransparent(await crop(src, LEAF, notLeaf))).png().toBuffer();
  const word = await (await toTransparent(await crop(src, WORDMARK, notWordmark))).png().toBuffer();
  const stacked = await toTransparent(await crop(src, STACKED));

  // Horizontal lockup: leaf as tall as the wordmark, small gap.
  const H = 320;
  const leafH = await sharp(leaf).resize({ height: H }).png().toBuffer();
  const wordH = await sharp(word).resize({ height: Math.round(H * 0.86) }).png().toBuffer();
  const [lm, wm] = await Promise.all([sharp(leafH).metadata(), sharp(wordH).metadata()]);
  const gap = Math.round(H * 0.12);
  const lockup = sharp({ create: { width: lm.width! + gap + wm.width!, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: leafH, left: 0, top: 0 },
      { input: wordH, left: lm.width! + gap, top: Math.round((H - wm.height!) / 2) },
    ])
    .png();
  const lockupBuf = await lockup.toBuffer();
  const outH = 160; // 2× the largest header height
  await sharp(lockupBuf).resize({ height: outH }).png({ compressionLevel: 9 }).toFile(join(publicImages, 'logo.png'));
  await sharp(lockupBuf).resize({ height: outH }).webp({ quality: 90, alphaQuality: 100 }).toFile(join(publicImages, 'logo.webp'));
  await stacked.resize({ width: 600 }).png({ compressionLevel: 9 }).toFile(join(publicImages, 'logo-stacked.png'));
  await sharp(leaf).resize({ height: 256 }).png({ compressionLevel: 9 }).toFile(join(publicImages, 'logo-mark.png'));

  // Favicon: leaf centred on a transparent square.
  await sharp(leaf)
    .resize({ width: 60, height: 60, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: 2, bottom: 2, left: 2, right: 2, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(join(appDir, 'icon.png'));
  await sharp(src).resize({ width: 180, height: 180 }).flatten({ background: '#ffffff' }).png().toFile(join(appDir, 'apple-icon.png'));

  const meta = await sharp(join(publicImages, 'logo.png')).metadata();
  return { width: meta.width!, height: meta.height! };
}
