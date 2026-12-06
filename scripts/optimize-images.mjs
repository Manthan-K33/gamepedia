import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const outDir = join(publicDir, 'opt');
const cacheDir = join(root, 'node_modules', '.cache', 'steam-heroes');
const manifestPath = join(root, 'src', 'data', 'image-manifest.json');

const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);
const games = catalog.games ?? [];

const logoBackdrops = JSON.parse(
  await readFile(join(root, 'src', 'data', 'hero-backdrops.json'), 'utf8')
);
const backdropSources = [...new Set(Object.values(logoBackdrops))];

const BOX_WIDTHS = [240, 360, 600];
const HERO_WIDTHS = [640, 960, 1440];
const STEAM_HERO_URLS = [
  (id) =>
    `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_hero.jpg`,
  (id) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_hero.jpg`,
];

const ext = (path) => extname(path).toLowerCase();
const base = (path) => path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'));
const localPath = (url) => join(publicDir, url.replace(/^\//, ''));

async function fetchSteamHero(appId) {
  const cached = join(cacheDir, `${appId}.jpg`);
  try {
    const info = await stat(cached);
    if (info.size > 20_000) {
      const buffer = await readFile(cached);
      const meta = await sharp(buffer).metadata();
      if (meta.width >= 1200) return { buffer, meta };
    }
  } catch {
    // Not cached yet.
  }

  for (const urlFor of STEAM_HERO_URLS) {
    try {
      const response = await fetch(urlFor(appId), {
        headers: { Accept: 'image/jpeg,image/*' },
      });
      if (!response.ok) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      const meta = await sharp(buffer).metadata();
      if (!meta.width || !meta.height || meta.width < 1200) continue;
      await mkdir(cacheDir, { recursive: true });
      await writeFile(cached, buffer);
      return { buffer, meta };
    } catch {
      // Try the next CDN path.
    }
  }
  return null;
}

async function writeVariant(source, width, outPath, quality) {
  await sharp(source)
    .resize({ width, fit: 'inside', withoutEnlargement: false })
    .webp({ quality, effort: 4 })
    .toFile(outPath);
}

function pickWidths(naturalWidth, targets) {
  const widths = targets.filter((width) => width <= naturalWidth * 1.35);
  if (widths.length === 0) widths.push(Math.min(naturalWidth, targets[0]));
  return [...new Set(widths)];
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const manifest = {};
const heroManifest = {};
const boxSources = [
  ...new Set(games.map((game) => game.box_image).filter(Boolean)),
];
const heroSources = new Set();

let done = 0;
async function processBox(source) {
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext(source))) return;
  let meta;
  try {
    meta = await sharp(localPath(source)).metadata();
  } catch {
    console.warn(`skip missing box art: ${source}`);
    return;
  }
  const variants = [];
  for (const width of pickWidths(meta.width, BOX_WIDTHS)) {
    const file = `${base(source)}-${width}.webp`;
    await writeVariant(localPath(source), width, join(outDir, file), 74);
    variants.push({ url: `/opt/${file}`, width });
  }
  manifest[source] = {
    width: meta.width,
    height: meta.height,
    alpha: Boolean(meta.hasAlpha),
    variants,
  };
  done += 1;
  if (done % 20 === 0) console.log(`  ${done} images encoded`);
}

for (const source of boxSources) await processBox(source);

let heroDone = 0;

async function processHero(source, steamAppId) {
  if (!source || !['.jpg', '.jpeg', '.png', '.webp'].includes(ext(source))) return;
  let input = localPath(source);
  let meta;
  try {
    meta = await sharp(input).metadata();
  } catch {
    console.warn(`skip missing hero art: ${source}`);
    return;
  }

  if (steamAppId && meta.width < 1200) {
    const hero = await fetchSteamHero(steamAppId);
    if (hero) {
      input = hero.buffer;
      meta = hero.meta;
    }
  }

  const variants = [];
  for (const width of pickWidths(meta.width, HERO_WIDTHS)) {
    const file = `${base(source)}-${width}.webp`;
    await writeVariant(input, width, join(outDir, file), 68);
    variants.push({ url: `/opt/${file}`, width });
  }
  heroManifest[source] = {
    width: meta.width,
    height: meta.height,
    alpha: Boolean(meta.hasAlpha),
    variants,
  };
  heroSources.add(source);
  heroDone += 1;
  if (heroDone % 20 === 0) console.log(`  ${heroDone} heroes encoded`);
}

for (const game of games) {
  await processHero(game.hero_image, game.steam_app_id);
}
for (const source of backdropSources) {
  await processHero(source);
}

for (const [source, hero] of Object.entries(heroManifest)) {
  if (!manifest[source]) manifest[source] = { ...hero };
  else manifest[source].hero = hero;
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const total = await stat(manifestPath);
console.log(
  `Optimized ${boxSources.length} box images and ${heroSources.size} heroes into ${outDir}. Manifest ${(total.size / 1024).toFixed(0)} KB.`
);
