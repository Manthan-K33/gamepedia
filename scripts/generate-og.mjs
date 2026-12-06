// Builds 1200x630 social cards for every game plus a branded default.
//
//   npm run images:og            # write any missing cards
//   npm run images:og -- --force # rebuild every card
//   npm run images:og -- --slug=elden-ring
//
// The cards are committed with the site so a normal production build does not
// need network access or image processing. Run this script after changing hero
// artwork or the card design.

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const ogDir = join(publicDir, 'og');
const catalog = JSON.parse(
  await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8')
);
const manifest = JSON.parse(
  await readFile(join(root, 'src', 'data', 'image-manifest.json'), 'utf8')
);
const heroBackdrops = JSON.parse(
  await readFile(join(root, 'src', 'data', 'hero-backdrops.json'), 'utf8')
);

const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.find((arg) => arg.startsWith('--slug='))?.slice(7) ?? null;
const games = (catalog.games ?? []).filter((game) => !only || game.slug === only);

const WIDTH = 1200;
const HEIGHT = 630;
const LABEL = 'GAMEPEDIA';

function localVariant(src, preferHero = true) {
  const entry = manifest[src];
  if (!entry) return null;
  const art = preferHero ? entry.hero ?? entry : entry;
  const variants = art?.variants ?? [];
  const largest = variants[variants.length - 1];
  if (!largest) return null;
  const file = join(publicDir, largest.url);
  if (!existsSync(file)) return null;
  return { file, width: art.width, height: art.height };
}

function remoteScreenshot(game) {
  const shot = game.screenshots?.[0]?.full;
  return shot && /^https?:\/\//.test(shot) ? shot : null;
}

async function fetchRemote(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'GamePedia/1.0 (social card generation; +https://gamepedia-2q9.pages.dev)',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function labelSvg({ dark = false, large = false } = {}) {
  const fill = dark ? '#0f172a' : '#ffffff';
  const opacity = dark ? '0.75' : '0.9';
  const size = large ? 54 : 20;
  const x = large ? 64 : 56;
  const y = large ? 520 : 566;
  const tagline = large
    ? `<text x="64" y="574" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="${fill}" fill-opacity="0.82">Game wiki &amp; price tracker</text>`
    : '';
  return Buffer.from(
    `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="700" letter-spacing="${large ? 4 : 3}" fill="${fill}" fill-opacity="${opacity}">${LABEL}</text>
      ${tagline}
    </svg>`
  );
}

function scrimSvg() {
  return Buffer.from(
    `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bottom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="48%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.72"/>
        </linearGradient>
        <linearGradient id="left" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.45"/>
          <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#left)"/>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bottom)"/>
    </svg>`
  );
}

async function wideCard(source, logoFile) {
  const base = await sharp(source)
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
    .toBuffer();
  const layers = [{ input: scrimSvg(), top: 0, left: 0 }];
  if (logoFile) {
    // Wordmarks are supplied black on transparent; invert them so they stay
    // readable over dark key art, matching the hero treatment on the site.
    const logo = await sharp(logoFile)
      .negate({ alpha: false })
      .resize({ width: 392, fit: 'inside' })
      .png()
      .toBuffer();
    const meta = await sharp(logo).metadata();
    layers.push({
      input: logo,
      top: Math.round(HEIGHT * 0.36) - Math.round((meta.height ?? 0) / 2),
      left: Math.round((WIDTH - (meta.width ?? 0)) / 2),
    });
  }
  layers.push({ input: labelSvg(), top: 0, left: 0 });
  return sharp(base).composite(layers).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
}

async function posterCard(source) {
  const background = await sharp(source)
    .resize(WIDTH, HEIGHT, { fit: 'cover' })
    .blur(34)
    .modulate({ brightness: 0.42, saturation: 1.15 })
    .toBuffer();
  const poster = await sharp(source)
    .resize({ height: 552, fit: 'inside' })
    .toBuffer();
  const meta = await sharp(poster).metadata();
  const posterLeft = Math.round(WIDTH * 0.5 - (meta.width ?? 0) / 2);
  const posterTop = Math.round((HEIGHT - (meta.height ?? 0)) / 2);
  return sharp(background)
    .composite([
      { input: scrimSvg(), top: 0, left: 0 },
      { input: poster, top: posterTop, left: posterLeft },
      { input: labelSvg(), top: 0, left: 0 },
    ])
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}

async function logoCard(logoFile) {
  const panel = Buffer.from(
    `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e8f4ff"/>
          <stop offset="55%" stop-color="#f8fafc"/>
          <stop offset="100%" stop-color="#dcfce7"/>
        </linearGradient>
      </defs>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
    </svg>`
  );
  const logo = await sharp(logoFile)
    .resize({ width: 760, fit: 'inside' })
    .png()
    .toBuffer();
  const meta = await sharp(logo).metadata();
  return sharp(panel)
    .composite([
      {
        input: logo,
        top: Math.round((HEIGHT - (meta.height ?? 0)) / 2) - 20,
        left: Math.round((WIDTH - (meta.width ?? 0)) / 2),
      },
      { input: labelSvg({ dark: true }), top: 0, left: 0 },
    ])
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}

async function buildCard(game) {
  const output = join(ogDir, `${game.slug}.jpg`);
  if (!force && existsSync(output)) return false;

  const heroKey = heroBackdrops[game.hero_image] ?? game.hero_image;
  const hero = localVariant(heroKey);
  const box = localVariant(game.box_image ?? game.hero_image, false);
  const originalEntry = manifest[game.hero_image];
  const originalArt = originalEntry?.hero ?? originalEntry;
  const ratio =
    originalArt?.width && originalArt?.height
      ? originalArt.width / originalArt.height
      : 0;
  const isLogo = Boolean(originalArt?.alpha);
  const isPoster = !isLogo && ratio > 0 && ratio < 1.4;

  let buffer;
  if (isLogo) {
    if (heroBackdrops[game.hero_image] && hero) {
      buffer = await wideCard(hero.file, box?.file);
    } else {
      const screenshot = remoteScreenshot(game);
      if (screenshot) {
        try {
          const remote = await fetchRemote(screenshot);
          buffer = await wideCard(remote, box?.file);
        } catch {
          buffer = await logoCard(box?.file ?? hero?.file);
        }
      } else {
        buffer = await logoCard(box?.file ?? hero?.file);
      }
    }
  } else if (isPoster) {
    const screenshot = remoteScreenshot(game);
    if (screenshot) {
      try {
        buffer = await wideCard(await fetchRemote(screenshot));
      } catch {
        buffer = await posterCard(hero?.file ?? box?.file);
      }
    } else {
      buffer = await posterCard(hero?.file ?? box?.file);
    }
  } else {
    buffer = await wideCard(hero?.file ?? box?.file);
  }

  await writeFile(output, buffer);
  return true;
}

async function buildDefault() {
  const output = join(ogDir, 'default.jpg');
  if (!force && existsSync(output)) return false;
  const cyberpunk = localVariant('/covers/cyberpunk-2077.jpg');
  if (!cyberpunk) throw new Error('Missing cyberpunk hero variant for the default card.');
  const base = await sharp(cyberpunk.file)
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
    .toBuffer();
  const overlay = Buffer.from(
    `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="dark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.82"/>
          <stop offset="62%" stop-color="#000000" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.12"/>
        </linearGradient>
        <linearGradient id="bottom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.8"/>
        </linearGradient>
      </defs>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#dark)"/>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bottom)"/>
      <rect x="64" y="420" width="64" height="4" fill="#38bdf8"/>
    </svg>`
  );
  const buffer = await sharp(base)
    .composite([
      { input: overlay, top: 0, left: 0 },
      { input: labelSvg({ large: true }), top: 0, left: 0 },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  await writeFile(output, buffer);
  return true;
}

await mkdir(ogDir, { recursive: true });
let written = 0;
for (const game of games) {
  if (await buildCard(game)) written += 1;
}
if (!only && (await buildDefault())) written += 1;
console.log(
  `Generated ${written} social card${written === 1 ? '' : 's'} in public/og.`
);
