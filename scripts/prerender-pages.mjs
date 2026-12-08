import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const rawTemplate = await readFile(join(dist, 'index.html'), 'utf8');

// Inline the single stylesheet so the first layout does not queue behind the
// font and hero requests. The HTML grows by the compressed CSS size, but the
// render-blocking round trip disappears, which is the dominant LCP cost on a
// throttled connection.
const stylesheet =
  /<link rel="stylesheet" crossorigin href="([^"]+)">/;
const stylesheetMatch = rawTemplate.match(stylesheet);
if (!stylesheetMatch) {
  throw new Error('dist/index.html is missing the client stylesheet.');
}
const css = await readFile(
  join(dist, stylesheetMatch[1].replace(/^\//, '')),
  'utf8'
);
if (css.includes('</style>')) {
  throw new Error('Client CSS cannot be inlined safely.');
}
const templateWithCss = rawTemplate.replace(
  stylesheet,
  () => `<style>${css}</style>`
);

// Vite's module script is deferred, but Chrome still runs it before the first
// paint when the page becomes renderable at the same moment the script is
// ready. Loading it only after the prerendered HTML has painted keeps the
// first paint free of both hydration and the 86 kB script download, letting
// the fonts and hero image finish sooner.
const moduleScript =
  /<script type="module" crossorigin src="([^"]+)"><\/script>/;
const moduleMatch = templateWithCss.match(moduleScript);
if (!moduleMatch) {
  throw new Error('dist/index.html is missing the client module script.');
}
const clientScript = moduleMatch[1];
const deferredModule = `<script>
      (function () {
        var loaded = false;
        function load() {
          if (loaded) return;
          loaded = true;
          var script = document.createElement('script');
          script.type = 'module';
          script.crossOrigin = 'anonymous';
          script.src = ${JSON.stringify(clientScript)};
          document.head.appendChild(script);
        }
        if ('PerformanceObserver' in window) {
          try {
            var observer = new PerformanceObserver(function (list) {
              if (list.getEntries().some(function (entry) { return entry.name === 'first-contentful-paint'; })) {
                observer.disconnect();
                setTimeout(load, 0);
              }
            });
            observer.observe({ type: 'paint', buffered: true });
          } catch (error) {
            load();
          }
        } else {
          load();
        }
        // Never leave the page without its app if no paint entry arrives.
        setTimeout(load, 4000);
      })();
    </script>`;
const template = templateWithCss.replace(moduleScript, () => deferredModule);

// The client bundle and the server renderer are built from the same source in
// the same run, so their component output is guaranteed to match at hydration.
const ssrEntry = pathToFileURL(
  join(root, 'dist-ssr', 'entry-server.js')
).href;
const { render, initialData } = await import(ssrEntry);

const dataScript = `<script type="application/json" id="gamepedia-data">${JSON.stringify(
  initialData
).replace(/</g, '\\u003c')}</script>`;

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
  )}" imagesrcset="${escapeHtml(srcset)}" imagesizes="100vw" type="image/webp" fetchpriority="high" />`;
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
  )}" imagesizes="(min-width: 1280px) 220px, (min-width: 640px) 30vw, 45vw" type="image/webp" fetchpriority="high" />`;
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

function injectApp(page, path) {
  const html = render(path);
  if (!page.includes('<div id="root"></div>')) {
    throw new Error('dist/index.html is missing the React root.');
  }
  return page.replace(
    '<div id="root"></div>',
    `${dataScript}
    <div id="root" data-ssr-path="${escapeHtml(path)}">${html}</div>`
  );
}

function renderPage(block, path) {
  if (!template.includes('<!-- seo:start -->')) {
    throw new Error('dist/index.html is missing the SEO markers.');
  }
  return injectApp(
    template.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, block),
    path
  );
}

// The home page keeps its existing head (index.html is the source for the
// default title, description, canonical and hero preload); only the body gets
// the prerendered app.
await writeFile(join(dist, 'index.html'), injectApp(template, '/'));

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
  });
  const directory = join(dist, 'game');
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, `${game.slug}.html`),
    renderPage(block, gamePath(game.slug))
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
await writeFile(join(dist, 'browse.html'), renderPage(browseBlock, '/browse'));

// The list itself is device-local, so this page is excluded from search and
// the sitemap but still needs a static shell for direct /wishlist visits.
const wishlistBlock = seoBlock({
  title: `Your Wishlist — ${SITE_NAME}`,
  description:
    'Games you saved on this device, with current store prices and discounts.',
  path: '/wishlist',
  noindex: true,
});
await writeFile(join(dist, 'wishlist.html'), renderPage(wishlistBlock, '/wishlist'));

const notFoundBlock = seoBlock({
  title: `Page not found — ${SITE_NAME}`,
  description: 'The page you are looking for does not exist.',
  path: '/',
  noindex: true,
});
await writeFile(join(dist, '404.html'), renderPage(notFoundBlock, '/404'));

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
