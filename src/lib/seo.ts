import { lowestPrice, storeHref } from './games';
import { logoHeroBackdrop } from './images';
import { gameCanonicalPath } from './routes';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_IMAGE,
  SITE_NAME,
  SITE_URL,
} from './site';
import type { GameSummary } from './types';

export interface SeoGame extends GameSummary {
  about?: string | null;
  platforms_released?: string[] | null;
}

export interface SeoInput {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  noindex?: boolean;
  game?: SeoGame;
}

function absolute(value: string): string {
  try {
    return new URL(value, SITE_URL).href;
  } catch {
    return SITE_URL;
  }
}

export function truncateDescription(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function setMeta(
  attr: 'name' | 'property',
  key: string,
  content: string
): void {
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`
  );
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string): void {
  document.head
    .querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
    ?.remove();
}

function setCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

function setJsonLd(data: unknown | null): void {
  const id = 'gamepedia-jsonld';
  const existing = document.getElementById(id);
  if (!data) {
    existing?.remove();
    return;
  }
  const script =
    existing instanceof HTMLScriptElement
      ? existing
      : document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  if (!existing) document.head.appendChild(script);
}

function gameJsonLd(game: SeoGame): Record<string, unknown> {
  const cheapest = lowestPrice(game);
  const description = game.short_description ?? game.about;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.title,
    url: absolute(gameCanonicalPath(game.slug)),
    applicationCategory: 'Game',
    genre: game.genres,
  };

  if (description) data.description = truncateDescription(description, 300);
  if (game.release_date) data.datePublished = game.release_date;
  if (game.developer) {
    data.developer = { '@type': 'Organization', name: game.developer };
  }
  if (game.publisher) {
    data.publisher = { '@type': 'Organization', name: game.publisher };
  }
  if (game.platforms_released?.length) {
    data.operatingSystem = game.platforms_released.join(', ');
  }

  const images = [
    logoHeroBackdrop(game.hero_image),
    game.hero_image,
    game.box_image,
  ]
    .filter((image): image is string => Boolean(image))
    .map(absolute);
  if (images.length > 0) data.image = images;

  if (cheapest && cheapest.price !== null) {
    data.offers = {
      '@type': 'Offer',
      price: cheapest.price,
      priceCurrency: cheapest.currency || 'USD',
      availability: 'https://schema.org/InStock',
      url: storeHref(cheapest, game.title),
    };
  }

  const canonical = absolute(gameCanonicalPath(game.slug));
  delete data['@context'];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      data,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: absolute('/'),
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Browse',
            item: absolute('/browse'),
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: game.title,
            item: canonical,
          },
        ],
      },
    ],
  };
}

export function gameSeo(game: SeoGame): SeoInput {
  const description =
    game.short_description ??
    game.about ??
    `Game information, screenshots, trailers, and store prices for ${game.title}.`;

  return {
    title: `${game.title} — ${SITE_NAME}`,
    description: truncateDescription(description),
    path: gameCanonicalPath(game.slug),
    image:
      logoHeroBackdrop(game.hero_image) ??
      game.hero_image ??
      game.box_image ??
      DEFAULT_IMAGE,
    game,
  };
}

export function applySeo({
  title,
  description,
  path,
  image,
  noindex = false,
  game,
}: SeoInput): void {
  const canonical = absolute(path);
  const imageUrl = absolute(image ?? DEFAULT_IMAGE);
  const summary = truncateDescription(description || DEFAULT_DESCRIPTION);

  document.title = title;
  setMeta('name', 'description', summary);
  setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');
  setCanonical(canonical);

  setMeta('property', 'og:site_name', SITE_NAME);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', summary);
  setMeta('property', 'og:url', canonical);
  setMeta('property', 'og:image', imageUrl);
  setMeta('property', 'og:image:alt', game ? `${game.title} artwork` : SITE_NAME);

  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', summary);
  setMeta('name', 'twitter:image', imageUrl);

  if (game) {
    setMeta(
      'name',
      'keywords',
      [game.title, ...game.genres, ...game.tags].filter(Boolean).join(', ')
    );
    setJsonLd(gameJsonLd(game));
  } else {
    removeMeta('name', 'keywords');
    setJsonLd(null);
  }
}
