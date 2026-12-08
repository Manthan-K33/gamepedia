import { expect, test, type Page } from '@playwright/test';

type InpEntry = {
  name: string;
  duration: number;
  startTime: number;
  interactionId: number;
};

type EventTimingEntry = PerformanceEntry & {
  interactionId?: number;
};

declare global {
  interface Window {
    __inp?: InpEntry[];
    __inpMark?: number;
  }
}

async function installObserver(page: Page) {
  await page.addInitScript(() => {
    window.__inp = [];
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const timing = entry as EventTimingEntry;
          if (!timing.interactionId) continue;
          window.__inp?.push({
            name: timing.name,
            duration: timing.duration,
            startTime: timing.startTime,
            interactionId: timing.interactionId,
          });
        }
      }).observe({
        type: 'event',
        durationThreshold: 16,
        buffered: true,
      } as PerformanceObserverInit);
    } catch {
      // Event Timing is Chromium-only; the suite runs on Chromium.
    }
  });
}

async function measureClick(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeVisible();
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    window.__inp = [];
    window.__inpMark = performance.now();
  });
  await target.click();
  await page.waitForTimeout(600);

  const durations = await page.evaluate(() => {
    const mark = window.__inpMark ?? 0;
    return (window.__inp ?? [])
      .filter((entry) => entry.startTime >= mark - 50)
      .map((entry) => entry.duration);
  });
  expect(durations.length, 'no event-timing entries captured').toBeGreaterThan(0);
  return Math.max(...durations);
}

const SCENARIOS = [
  { name: 'home wishlist toggle', path: '/', selector: 'button[aria-label^="Add "]' },
  { name: 'browse wishlist toggle', path: '/browse', selector: 'button[aria-label^="Add "]' },
  { name: 'detail section jump', path: '/game/fortnite', selector: '[data-section="media"]' },
];

test.describe('interaction latency', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'INP gate runs on the mobile profile');
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await installObserver(page);
  });

  for (const scenario of SCENARIOS) {
    test(`${scenario.name} < 200 ms`, async ({ page }) => {
      await page.goto(scenario.path, { waitUntil: 'load' });
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForSelector('html[data-hydrated]');

      const duration = await measureClick(page, scenario.selector);
      console.log(`${scenario.name}: ${Math.round(duration)} ms`);
      expect(duration, `${scenario.name} took ${Math.round(duration)} ms`).toBeLessThan(200);
    });
  }
});
