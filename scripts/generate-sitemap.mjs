import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://gamepedia-2q9.pages.dev';

const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);

const generated = catalog.generated_at
  ? new Date(catalog.generated_at)
  : new Date();
const lastmod = Number.isNaN(generated.getTime())
  ? new Date().toISOString().slice(0, 10)
  : generated.toISOString().slice(0, 10);

const paths = [
  '/',
  '/browse/',
  ...(catalog.games ?? []).map(
    (game) => `/game/${encodeURIComponent(game.slug)}/`
  ),
];

const urls = paths
  .map(
    (path) =>
      `  <url>\n    <loc>${SITE_URL}${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`
  )
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

await writeFile(join(root, 'public', 'sitemap.xml'), xml);
console.log(`Wrote public/sitemap.xml: ${paths.length} URLs`);
