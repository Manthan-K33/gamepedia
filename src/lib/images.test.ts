import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import catalog from '@/data/catalog.json';
import heroBackdrops from '@/data/hero-backdrops.json';
import manifest from '@/data/image-manifest.json';
import {
  boxFit,
  heroFit,
  heroSrcSet,
  imageSrcSet,
  isTransparentHero,
  logoHeroBackdrop,
} from './images';

const games = catalog.games as {
  slug: string;
  box_image: string | null;
  hero_image: string | null;
}[];

const sources = [
  ...new Set([
    ...games
      .flatMap((game) => [game.box_image, game.hero_image])
      .filter((source): source is string => Boolean(source)),
    ...Object.values(heroBackdrops as Record<string, string>),
  ]),
];

interface Entry {
  variants: { url: string }[];
  hero?: { variants: { url: string }[] };
}

const entries = Object.values(manifest as Record<string, Entry>);

describe('optimized images', () => {
  it('has responsive variants for every catalog image', () => {
    const missing = sources.filter(
      (source) => !(manifest as Record<string, unknown>)[source]
    );
    expect(missing).toEqual([]);
  });

  it('points every variant at a generated WebP file', () => {
    const missing: string[] = [];
    for (const entry of entries) {
      const variants = [...entry.variants, ...(entry.hero?.variants ?? [])];
      for (const variant of variants) {
        const file = join(process.cwd(), 'public', variant.url.replace(/^\//, ''));
        if (!existsSync(file)) missing.push(variant.url);
      }
    }
    expect(missing).toEqual([]);
  });

  it('builds width descriptors for card and hero art', () => {
    expect(imageSrcSet('/covers/elden-ring.box.jpg')).toMatch(
      /\/opt\/elden-ring\.box-240\.webp 240w/
    );
    expect(heroSrcSet('/covers/elden-ring.hero.jpg')).toMatch(
      /\/opt\/elden-ring\.hero-1440\.webp 1440w/
    );
    expect(imageSrcSet('/covers/not-in-the-manifest.jpg')).toBeUndefined();
  });

  it('keeps posters and transparent logos out of a full-bleed crop', () => {
    expect(heroFit('/covers/the-legend-of-zelda-tears-of-the-kingdom.jpg')).toBe(
      'contain'
    );
    expect(heroFit('/covers/fortnite.png')).toBe('contain');
    expect(heroFit('/covers/elden-ring.hero.jpg')).toBe('cover');
    expect(heroFit(null)).toBe('cover');
  });

  it('fills every card cover and keeps only wordmarks on a panel', () => {
    expect(boxFit('/covers/animal-crossing-new-horizons.jpg')).toBe('cover');
    expect(boxFit('/covers/cyberpunk-2077.jpg')).toBe('cover');
    expect(boxFit('/covers/grand-theft-auto-v.png')).toBe('cover');
    expect(boxFit('/covers/fortnite.png')).toBe('logo');
    expect(boxFit('/covers/minecraft.png')).toBe('logo');
    expect(boxFit('/covers/hades.box.jpg')).toBe('cover');
    expect(boxFit(null)).toBe('cover');
  });

  it('marks transparent logo art for a light backing', () => {
    expect(isTransparentHero('/covers/fortnite.png')).toBe(true);
    expect(isTransparentHero('/covers/minecraft.png')).toBe(true);
    expect(isTransparentHero('/covers/elden-ring.hero.jpg')).toBe(false);
    expect(isTransparentHero(null)).toBe(false);
  });

  it('pairs the Fortnite wordmark with official key art', () => {
    expect(logoHeroBackdrop('/covers/fortnite.png')).toBe(
      '/covers/fortnite.hero.jpg'
    );
    expect(logoHeroBackdrop('/covers/minecraft.png')).toBeUndefined();
    expect(logoHeroBackdrop(null)).toBeUndefined();
  });
});
