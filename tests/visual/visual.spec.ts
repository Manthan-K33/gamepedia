import { expect, test, type Page } from '@playwright/test';

const ROUTES = [
  { name: 'home', path: '/' },
  { name: 'browse', path: '/browse' },
  { name: 'fortnite', path: '/game/fortnite' },
  { name: 'wishlist', path: '/wishlist', seedWishlist: true },
];

async function settle(page: Page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
      }
      html { scroll-behavior: auto !important; }
    `,
  });

  await page.evaluate(async () => {
    await document.fonts.ready;
    const pending = [...document.images].filter((image) => {
      const rect = image.getBoundingClientRect();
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
    await Promise.all(
      [...document.images]
        .filter((image) => image.complete)
        .map((image) => image.decode().catch(() => undefined))
    );
  });

  await page.waitForTimeout(400);
}

for (const route of ROUTES) {
  test(`${route.name}: visual baseline`, async ({ page }) => {
    if (route.seedWishlist) {
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'gamepedia:wishlist',
          JSON.stringify(['fortnite', 'celeste', 'hades'])
        );
      });
    }

    await page.goto(route.path, { waitUntil: 'load' });
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForSelector('html[data-hydrated]');
    await settle(page);
    await page.mouse.move(0, 0);

    await expect(page).toHaveScreenshot(`${route.name}.png`);
  });
}
