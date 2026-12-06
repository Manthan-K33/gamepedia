import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const SITE_URL = 'https://gamepedia-2q9.pages.dev';
const SITE_NAME = 'GamePedia';
const DEFAULT_IMAGE = '/og/default.jpg';
const ogImage = (slug) => `/og/${slug}.jpg`;

const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);
const imageManifest = JSON.parse(
  await readFile(join(root, 'src', 'data', 'image-manifest.json'), 'utf8')
);
const heroBackdrops = JSON.parse(
  await readFile(join(root, 'src', 'data', 'hero-backdrops.json'), 'utf8')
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

function heroPreload(game) {
  const source = heroBackdrops[game.hero_image] ?? game.hero_image;
  const entry = imageManifest[source];
  const variants = entry?.hero?.variants ?? entry?.variants;
  if (!variants || variants.length === 0) return null;
  const largest = variants[variants.length - 1];
  const srcset = variants
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(', ');
  return `<link rel="preload" as="image" href="${escapeHtml(
    largest.url
  )}" imagesrcset="${escapeHtml(srcset)}" imagesizes="100vw" type="image/webp" />`;
}

function boxPreload(game) {
  const src = game.box_image ?? game.hero_image;
  const entry = imageManifest[src];
  const variants = entry?.variants;
  if (!variants || variants.length === 0) return null;
  const largest = variants[variants.length - 1];
  const srcset = variants
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(', ');
  return `<link rel="preload" as="image" href="${escapeHtml(
    largest.url
  )}" imagesrcset="${escapeHtml(
    srcset
  )}" imagesizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw" type="image/webp" />`;
}

function apiPreload(path) {
  return `<link rel="preload" href="${escapeHtml(
    path
  )}" as="fetch" crossorigin="anonymous" />`;
}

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
    url: absolute(gamePath(game.slug)),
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

  const images = [
    ogImage(game.slug),
    heroBackdrops[game.hero_image],
    game.hero_image,
    game.box_image,
  ]
    .filter(Boolean)
    .map(absolute);
  if (images.length > 0) data.image = images;

  if (cheapest) {
    data.offers = {
      '@type': 'Offer',
      price: cheapest.price,
      priceCurrency: cheapest.currency || 'USD',
      availability: 'https://schema.org/InStock',
      url: cheapest.product_url ?? cheapest.store_url ?? absolute(gamePath(game.slug)),
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      { ...data, '@context': undefined },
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
            item: absolute(gamePath(game.slug)),
          },
        ],
      },
    ],
  };
}

function cheapestPrice(game) {
  return (game?.game_prices ?? [])
    .filter((price) => price.price !== null)
    .reduce(
      (best, price) => (!best || price.price < best.price ? price : best),
      null
    );
}

function seoBlock({
  title,
  description,
  path,
  image,
  noindex = false,
  game,
  preloads = [],
}) {
  const canonical = absolute(path);
  const imageUrl = absolute(image ?? DEFAULT_IMAGE);
  const summary = truncate(description);
  const robots = noindex ? 'noindex, nofollow' : 'index, follow';
  const cheapest = game ? cheapestPrice(game) : null;
  const lines = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(summary)}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
  ];
  const preload = game ? heroPreload(game) : null;
  if (preload) lines.push(preload);
  for (const extra of preloads) if (extra) lines.push(extra);
  lines.push(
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
    `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`
  );
  if (cheapest) {
    lines.push(
      `<meta property="product:price:amount" content="${cheapest.price}" />`,
      `<meta property="product:price:currency" content="${escapeHtml(
        cheapest.currency || 'USD'
      )}" />`
    );
  }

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

function gameSnapshot(game) {
  const cheapest = cheapestPrice(game);
  const entry = imageManifest[game.hero_image ?? game.box_image];
  const variants = entry?.hero?.variants ?? entry?.variants ?? [];
  const largest = variants[variants.length - 1];
  const src = largest?.url ?? game.hero_image ?? game.box_image ?? '';
  const srcset = variants
    .map((variant) => `${variant.url} ${variant.width}w`)
    .join(', ');
  const score = game.metacritic_score ?? game.rating;
  const year = game.release_date?.slice(0, 4);
  const meta = [
    score !== null && score !== undefined ? `Metacritic ${score}` : null,
    year,
    ...(game.genres ?? []).slice(0, 3),
  ]
    .filter(Boolean)
    .join(' · ');

  return `<noscript>
      <div style="max-width:80rem;margin:0 auto;padding:2rem 1rem;color:#f8fafc;font-family:system-ui,sans-serif">
        ${
          src
            ? `<img src="${escapeHtml(src)}"${
                srcset
                  ? ` srcset="${escapeHtml(srcset)}" sizes="100vw"`
                  : ''
              } alt="${escapeHtml(game.title)} artwork" style="width:100%;max-height:420px;object-fit:cover;border-radius:12px;background:#121218" />`
            : ''
        }
        <p style="margin:1.5rem 0 0;color:#38bdf8;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">GamePedia</p>
        <h1 style="margin:.5rem 0 0;font-size:2rem;line-height:1.15">${escapeHtml(
          game.title
        )}</h1>
        <p style="margin:.75rem 0 0;color:#cbd5e1;font-size:14px">${escapeHtml(
          meta
        )}</p>
        <p style="margin:1rem 0 0;max-width:44rem;color:#cbd5e1;line-height:1.6">${escapeHtml(
          truncate(game.about ?? game.short_description ?? game.wiki?.extract ?? '', 320)
        )}</p>
        ${
          cheapest
            ? `<p style="margin:1.25rem 0 0;font-size:18px"><strong>${escapeHtml(
                String(cheapest.price)
              )}</strong> ${escapeHtml(cheapest.currency || 'USD')} at ${escapeHtml(
                cheapest.platforms?.name ?? 'the store'
              )}</p>
            <p style="margin:.75rem 0 0"><a href="${escapeHtml(
              cheapest.product_url ?? cheapest.store_url ?? absolute(gamePath(game.slug))
            )}" style="display:inline-block;padding:.65rem 1rem;border-radius:6px;background:#34d399;color:#022c22;font-weight:700;text-decoration:none">Go to store</a></p>`
            : ''
        }
        <p style="margin:1.5rem 0 0;color:#94a3b8;font-size:12px">Enable JavaScript to browse the full interactive entry.</p>
      </div>
    </noscript>`;
}

function renderPage(block, snapshot = '') {
  if (!template.includes('<!-- seo:start -->')) {
    throw new Error('dist/index.html is missing the SEO markers.');
  }
  return template
    .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, block)
    .replace(
      '<div id="root"></div>',
      `<div id="root">${snapshot}</div>`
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
    path: gamePath(game.slug),
    image: ogImage(game.slug),
    game,
    preloads: [apiPreload(`/api/game/${encodeURIComponent(game.slug)}`)],
  });
  const directory = join(dist, 'game');
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, `${game.slug}.html`),
    renderPage(block, gameSnapshot(game))
  );
}

const browsePreloads = [...games]
  .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))
  .slice(0, 2)
  .map(boxPreload)
  .filter(Boolean);

const browseBlock = seoBlock({
  title: `Browse ${games.length} Games — ${SITE_NAME}`,
  description: `Browse ${games.length} games by genre, platform, price, and rating. Compare live store prices and find your next game.`,
  path: '/browse',
  preloads: browsePreloads,
});
await writeFile(join(dist, 'browse.html'), renderPage(browseBlock));

// The list itself is device-local, so this page is excluded from search and
// the sitemap but still needs a static shell for direct /wishlist visits.
const wishlistBlock = seoBlock({
  title: `Your Wishlist — ${SITE_NAME}`,
  description:
    'Games you saved on this device, with current store prices and discounts.',
  path: '/wishlist',
  noindex: true,
});
await writeFile(join(dist, 'wishlist.html'), renderPage(wishlistBlock));

const notFoundBlock = seoBlock({
  title: `Page not found — ${SITE_NAME}`,
  description: 'The page you are looking for does not exist.',
  path: '/',
  noindex: true,
});
await writeFile(join(dist, '404.html'), renderPage(notFoundBlock));

// Pages resolves clean URLs from the flat `.html` files above. Old trailing
// slash links are redirected to the canonical no-slash URL; there is no SPA
// fallback, so unknown paths keep the prerendered 404.
await writeFile(
  join(dist, '_redirects'),
  [
    '/browse/ /browse 308',
    '/wishlist/ /wishlist 308',
    '/game/*/ /game/:splat 308',
    '',
  ].join('\n')
);

console.log(
  `Prerendered ${games.length} game pages, /browse, /wishlist, and 404.html.`
);
