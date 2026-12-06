import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://gamepedia-2q9.pages.dev';

const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);

// The catalog does not track per-page modification dates, so the sitemap
// omits <lastmod> rather than claiming every page changed on one build date.
const paths = [
  '/',
  '/browse',
  ...(catalog.games ?? []).map(
    (game) => `/game/${encodeURIComponent(game.slug)}`
  ),
];

const urls = paths
  .map((path) => `  <url>\n    <loc>${SITE_URL}${path}</loc>\n  </url>`)
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

await writeFile(join(root, 'public', 'sitemap.xml'), xml);
console.log(`Wrote public/sitemap.xml: ${paths.length} URLs`);
