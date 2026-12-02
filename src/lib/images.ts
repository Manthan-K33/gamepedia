import manifest from '@/data/image-manifest.json';

interface ImageVariant {
  url: string;
  width: number;
}

interface ImageEntry {
  width: number;
  height: number;
  alpha?: boolean;
  variants: ImageVariant[];
  hero?: {
    width: number;
    height: number;
    alpha?: boolean;
    variants: ImageVariant[];
  };
}

const images = manifest as Record<string, ImageEntry>;

export function imageEntry(src?: string | null): ImageEntry | undefined {
  return src ? images[src] : undefined;
}

function candidates(src: string | null | undefined, kind: 'box' | 'hero') {
  const entry = imageEntry(src);
  if (!entry) return undefined;
  return kind === 'hero' ? (entry.hero?.variants ?? entry.variants) : entry.variants;
}

function toSrcSet(variants?: ImageVariant[]): string | undefined {
  if (!variants || variants.length === 0) return undefined;
  return variants
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(', ');
}

/** Responsive WebP candidates for card and poster artwork. */
export function imageSrcSet(src?: string | null): string | undefined {
  return toSrcSet(candidates(src, 'box'));
}

/** Responsive WebP candidates for wide hero artwork. */
export function heroSrcSet(src?: string | null): string | undefined {
  return toSrcSet(candidates(src, 'hero'));
}

/**
 * Portrait posters and transparent logos do not survive a full-bleed crop.
 * They are shown whole instead: logos on a light panel, posters over a
 * blurred copy of the same art.
 */
export function heroFit(src?: string | null): 'cover' | 'contain' {
  const entry = imageEntry(src);
  if (!entry) return 'cover';
  const art = entry.hero ?? entry;
  if (!art.height) return 'cover';
  if (art.alpha) return 'contain';
  const ratio = art.width / art.height;
  return ratio < 1.4 || ratio > 4 ? 'contain' : 'cover';
}

/**
 * Card covers are 2:3. Nearly every box image matches that ratio, but a few
 * are near-square key art or transparent wordmarks that should not be cropped.
 */
export function boxFit(src?: string | null): 'cover' | 'contain' | 'logo' {
  const entry = imageEntry(src);
  if (!entry || !entry.height) return 'cover';
  const ratio = entry.width / entry.height;
  if (ratio < 0.78) return 'cover';
  if (ratio > 0.95 && entry.alpha) return 'logo';
  return 'contain';
}

/** Transparent logo artwork needs a light backing to stay legible. */
export function isTransparentHero(src?: string | null): boolean {
  const entry = imageEntry(src);
  const art = entry?.hero ?? entry;
  return Boolean(art?.alpha);
}
