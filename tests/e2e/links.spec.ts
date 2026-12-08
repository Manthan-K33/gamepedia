import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const sitemapPath = fileURLToPath(new URL('../../public/sitemap.xml', import.meta.url));
const sitemapXml = readFileSync(sitemapPath, 'utf8');
const sitemapUrls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  (match) => new URL(match[1])
);
const site = sitemapUrls[0].origin;
const knownPaths = new Set([...sitemapUrls.map((url) => url.pathname), '/wishlist']);
const paths = [...knownPaths];
const CHUNKS = 4;

async function loadPage(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  return response;
}

for (let chunk = 0; chunk < CHUNKS; chunk += 1) {
  test(`internal links resolve (chunk ${chunk + 1}/${CHUNKS})`, async ({ page, request }) => {
    test.skip(test.info().project.name !== 'desktop', 'Link crawl is viewport-independent');
    test.setTimeout(300_000);
    const broken: string[] = [];
    const assetStatus = new Map<string, number>();
    const chunkPaths = paths.filter((_, index) => index % CHUNKS === chunk);

    for (const pagePath of chunkPaths) {
      const response = await loadPage(page, pagePath);
      if (response?.status() !== 200) {
        broken.push(`${pagePath} -> HTTP ${response?.status() ?? 'no response'}`);
        continue;
      }

      try {
        await expect(page.locator('h1').first()).toBeVisible({ timeout: 8_000 });
      } catch {
        broken.push(`${pagePath} -> no visible h1`);
        continue;
      }

      const anchors = await page.locator('a[href]').evaluateAll((nodes) =>
        nodes.map((node) => (node.getAttribute('href') ?? '').trim())
      );

      for (const href of anchors) {
        if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) continue;

        let url: URL;
        try {
          url = new URL(href, site + pagePath);
        } catch {
          broken.push(`${pagePath} -> invalid href ${href}`);
          continue;
        }

        if (url.origin !== site) {
          if (url.protocol !== 'https:') {
            broken.push(`${pagePath} -> insecure external link ${href}`);
          }
          continue;
        }
        if (url.pathname.startsWith('/api/')) continue;

        if (url.hash && url.pathname === pagePath) {
          const id = decodeURIComponent(url.hash.slice(1));
          const exists = await page.evaluate(
            (target) => Boolean(document.getElementById(target)),
            id
          );
          if (!exists) broken.push(`${pagePath} -> missing anchor #${id}`);
        }

        if (knownPaths.has(url.pathname)) continue;

        let status = assetStatus.get(url.pathname);
        if (status === undefined) {
          status = (await request.head(url.pathname)).status();
          if (status === 405) status = (await request.get(url.pathname)).status();
          assetStatus.set(url.pathname, status);
        }
        if (status >= 400) broken.push(`${pagePath} -> ${href} (HTTP ${status})`);
      }
    }

    expect(broken, broken.join('\n')).toEqual([]);
  });
}
