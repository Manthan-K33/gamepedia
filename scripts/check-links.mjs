import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const checkExternal = process.argv.includes('--external');
const site = 'https://gamepedia-2q9.pages.dev';

const fileCache = new Map();

async function isFile(target) {
  if (fileCache.has(target)) return fileCache.get(target);
  let exists = false;
  try {
    exists = (await stat(target)).isFile();
  } catch {
    exists = false;
  }
  fileCache.set(target, exists);
  return exists;
}

async function resolveDistFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const clean = decoded.replace(/^\/+/, '');
  const candidates =
    decoded === '/' || decoded === ''
      ? ['index.html']
      : [clean, `${clean}.html`, path.posix.join(clean, 'index.html')];

  for (const candidate of candidates) {
    const absolute = path.resolve(distDir, candidate);
    if (!absolute.startsWith(distDir + path.sep) && absolute !== distDir) continue;
    if (await isFile(absolute)) return absolute;
  }
  return null;
}

function getReferences(html) {
  const refs = new Set();
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) refs.add(match[1]);
  for (const match of html.matchAll(/(?:srcset|imagesrcset)="([^"]+)"/g)) {
    for (const part of match[1].split(',')) {
      const candidate = part.trim().split(/\s+/)[0];
      if (candidate) refs.add(candidate);
    }
  }
  return refs;
}

const sitemapXml = await readFile(path.join(root, 'public', 'sitemap.xml'), 'utf8');
const pagePaths = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  (match) => new URL(match[1]).pathname
);

const broken = [];
const external = new Set();
let internalCount = 0;

for (const pagePath of pagePaths) {
  const file = await resolveDistFile(pagePath);
  if (!file || !file.endsWith('.html')) {
    broken.push(`${pagePath} -> sitemap page has no built HTML`);
    continue;
  }

  const html = await readFile(file, 'utf8');
  if (!/<title>[^<]+<\/title>/.test(html)) broken.push(`${pagePath} -> missing title`);
  if (!/<link rel="canonical" href="[^"]+"/.test(html)) broken.push(`${pagePath} -> missing canonical`);

  for (const raw of getReferences(html)) {
    if (!raw || raw.startsWith('#') || /^(data|mailto|tel|javascript):/i.test(raw)) continue;

    const url = new URL(raw.replace(/&amp;/g, '&'), site + pagePath);
    if (url.origin !== site) {
      external.add(url.href);
      continue;
    }
    if (url.pathname.startsWith('/api/')) continue;

    internalCount += 1;
    const target = await resolveDistFile(url.pathname);
    if (!target) broken.push(`${pagePath} -> ${raw} (missing file)`);
  }
}

if (checkExternal && external.size > 0) {
  const statuses = new Map();
  await Promise.all(
    [...external].map(async (url) => {
      try {
        const response = await fetch(url, {
          redirect: 'follow',
          signal: AbortSignal.timeout(15_000),
          headers: {
            'user-agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
            accept: 'text/html,application/xhtml+xml',
          },
        });
        await response.body?.cancel();
        statuses.set(url, response.status);
      } catch (error) {
        statuses.set(url, `ERR ${error.name}`);
      }
    })
  );

  for (const [url, status] of statuses) {
    if (typeof status === 'number' && status < 400) continue;
    if (status === 401 || status === 403 || status === 405 || status === 429) {
      console.warn(`warn ${url} -> ${status} (bot protection?)`);
      continue;
    }
    broken.push(`external ${url} -> ${status}`);
  }
}

console.log(
  `Checked ${pagePaths.length} pages and ${internalCount} internal refs; ` +
    `${external.size} external refs ${checkExternal ? 'checked' : 'skipped'}.`
);

if (broken.length > 0) {
  for (const item of broken) console.error(`BROKEN ${item}`);
  console.error(`\n${broken.length} broken link(s).`);
  process.exit(1);
}

console.log('All links resolve.');
