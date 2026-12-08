import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const ROUTES = [
  { name: 'home', path: '/' },
  { name: 'browse', path: '/browse' },
  { name: 'detail', path: '/game/fortnite', revealTab: 'Media' },
  { name: 'wishlist', path: '/wishlist', seedWishlist: true },
];

for (const route of ROUTES) {
  test(`${route.name}: WCAG A/AA and no horizontal overflow`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    if (route.seedWishlist) {
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'gamepedia:wishlist',
          JSON.stringify(['fortnite', 'celeste', 'hades'])
        );
      });
    }

    const response = await page.goto(route.path, { waitUntil: 'load' });
    expect(response?.status(), `unexpected status for ${route.path}`).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByLabel('Search games')).toBeVisible();
    // Hydration runs after the prerendered paint; interact only once the app
    // has committed its effects.
    await page.waitForSelector('html[data-hydrated]');

    if (route.revealTab) {
      await page.locator('nav button').filter({ hasText: route.revealTab }).first().click();
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBeGreaterThan(300);
    }

    await page.evaluate(async () => {
      await document.fonts.ready;
      const pending = [...document.images].filter((image) => {
        const rect = image.getBoundingClientRect();
        // Cards in the mobile snap carousel sit off-screen horizontally but
        // still report a vertical position inside the viewport. Lazy images
        // there never start loading, so only wait for images in both axes.
        return (
          !image.complete &&
          rect.bottom > 0 &&
          rect.top < window.innerHeight &&
          rect.right > 0 &&
          rect.left < window.innerWidth
        );
      });
      await Promise.all(
        pending.map(
          (image) =>
            new Promise<void>((resolve) => {
              image.addEventListener('load', () => resolve(), { once: true });
              image.addEventListener('error', () => resolve(), { once: true });
            })
        )
      );
    });
    await page.waitForTimeout(300);

    const viewport = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(
      viewport.scrollWidth,
      `horizontal overflow: ${viewport.scrollWidth}px > ${viewport.clientWidth}px`
    ).toBeLessThanOrEqual(viewport.clientWidth + 1);

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const violations = results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target.join(' ')),
    }));
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);

    expect(pageErrors, pageErrors.join('\n')).toEqual([]);
  });
}
