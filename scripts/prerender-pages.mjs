import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const SITE_URL = 'https://gamepedia-2q9.pages.dev';
const SITE_NAME = 'GamePedia';
const DEFAULT_IMAGE = '/covers/cyberpunk-2077.jpg';

const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);
const games = catalog.games ?? [];
const template = await readFile(join(dist, 'index.html'), 'utf8');

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]
  );

const absolute = (value) => {
  try {
    return new URL(value, SITE_URL).href;
  } catch {
    return SITE_URL;
  }
};

const truncate = (value, max = 158) => {
  const clean = String(value).replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};

const gamePath = (slug) => `/game/${encodeURIComponent(slug)}`;

function gameJsonLd(game) {
  const priced = (game.game_prices ?? []).filter(
    (price) => price.price !== null
  );
  const cheapest = priced.reduce(
    (best, price) => (!best || price.price < best.price ? price : best),
    null
  );
  const description = game.short_description ?? game.about ?? game.wiki?.extract;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.title,
    url: absolute(`${gamePath(game.slug)}/`),
    applicationCategory: 'Game',
    genre: game.genres ?? [],
  };

  if (description) data.description = truncate(description, 300);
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
  if (game.wiki?.url) data.sameAs = game.wiki.url;

  const images = [game.hero_image, game.box_image]
    .filter(Boolean)
    .map(absolute);
  if (images.length > 0) data.image = images;

  if (cheapest) {
    data.offers = {
      '@type': 'Offer',
      price: cheapest.price,
      priceCurrency: cheapest.currency || 'USD',
      availability: 'https://schema.org/InStock',
      url: cheapest.product_url ?? cheapest.store_url ?? absolute(`${gamePath(game.slug)}/`),
    };
  }

  return data;
}

function seoBlock({ title, description, path, image, noindex = false, game }) {
  const canonical = absolute(path);
  const imageUrl = absolute(image ?? DEFAULT_IMAGE);
  const summary = truncate(description);
  const robots = noindex ? 'noindex, nofollow' : 'index, follow';
  const lines = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(summary)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    '',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(summary)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(
      game ? `${game.title} artwork` : SITE_NAME
    )}" />`,
    '',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(summary)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
  ];

  if (game) {
    const keywords = [game.title, ...(game.genres ?? []), ...(game.tags ?? [])]
      .filter(Boolean)
      .join(', ');
    if (keywords) {
      lines.push(`<meta name="keywords" content="${escapeHtml(keywords)}" />`);
    }
    const jsonLd = JSON.stringify(gameJsonLd(game)).replace(/</g, '\\u003c');
    lines.push(
      `<script type="application/ld+json" id="gamepedia-jsonld">${jsonLd}</script>`
    );
  }

  return `<!-- seo:start -->\n    ${lines.join('\n    ')}\n    <!-- seo:end -->`;
}

function renderPage(block) {
  if (!template.includes('<!-- seo:start -->')) {
    throw new Error('dist/index.html is missing the SEO markers.');
  }
  return template.replace(
    /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,
    block
  );
}

for (const game of games) {
  if (!/^[a-z0-9-]+$/.test(game.slug)) {
    throw new Error(`Unsafe slug for a static page: ${game.slug}`);
  }
  const description =
    game.short_description ??
    game.about ??
    game.wiki?.extract ??
    `Game information, screenshots, trailers, and store prices for ${game.title}.`;
  const block = seoBlock({
    title: `${game.title} — ${SITE_NAME}`,
    description,
    path: `${gamePath(game.slug)}/`,
    image: game.hero_image ?? game.box_image,
    game,
  });
  const directory = join(dist, 'game', game.slug);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'index.html'), renderPage(block));
}

const browseBlock = seoBlock({
  title: `Browse ${games.length} Games — ${SITE_NAME}`,
  description: `Browse ${games.length} games by genre, platform, price, and rating. Compare live store prices and find your next game.`,
  path: '/browse/',
});
await mkdir(join(dist, 'browse'), { recursive: true });
await writeFile(join(dist, 'browse', 'index.html'), renderPage(browseBlock));

const notFoundBlock = seoBlock({
  title: `Page not found — ${SITE_NAME}`,
  description: 'The page you are looking for does not exist.',
  path: '/',
  noindex: true,
});
await writeFile(join(dist, '404.html'), renderPage(notFoundBlock));

// Cloudflare Pages serves directory indexes at a trailing slash and redirects
// the extensionless path there automatically. Custom rules would loop, so the
// generated file intentionally contains no redirect rules.
await writeFile(
  join(dist, '_redirects'),
  '# No custom redirects: Cloudflare Pages resolves prerendered directory indexes.\n'
);

console.log(
  `Prerendered ${games.length} game pages, /browse, and 404.html.`
);
