# GamePedia quality program

Approved direction: cinematic editorial. Scope: Home, Browse, Detail, Footer, plus
Wishlist touch fixes and header polish. The existing 115-game catalog is enriched
rather than expanded. Official game assets only.

## Quality gates

Every phase must pass:

- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
- axe: 0 WCAG A/AA violations at 390, 714, 781, 1024, 1440
- No horizontal overflow at those widths
- LCP < 2.5 s on mobile slow 4G, CLS < 0.1, INP < 200 ms
- Initial JS <= 200 kB gzip
- Valid JSON-LD, canonical, and Open Graph metadata
- Screenshots reviewed at 390, 714, 781, 1440

## Phase 1 - Design system and typography

- Self-host Archivo variable (600-800 use, latin subset, woff2, preloaded) as the
  display face. Inter stays the body face.
- Tokens: ink surfaces `#08080b`, `#0b0b0f`, `#0e0e12`, `#121218`, `#17171f`;
  sky `#38bdf8` accent; amber scores; emerald price drops only.
- Type scale: 56/48/40/32 display, 28/24 section, 20 card, 16 body, 14 small,
  12 micro. Display tracking `-0.02em`.
- Editorial primitives: `Eyebrow`, `SectionHeader`, `EditorialCard`, `StatBlock`.
- Motion 150-200 ms, respects `prefers-reduced-motion`.
- Gate: CLS remains 0 after the font swap.

## Phase 2 - Home, Browse, Footer

### Home

- Keep the wide hero art. Add eyebrow, display H1, one-line dek, meta row
  (Metacritic, platforms, price), two CTAs. Arrows bottom-right; autoplay pauses
  on hover and focus.
- Remove the selector strip. Replace it with "Featured this week": 5-7 consistently
  cropped 16:9 cards using `/opt` hero variants, titles as text, no light logo panels.
- Sections: Editor's picks (8), Price drops (D1 history, fallback "Best under $20"),
  Browse by genre, Recently added (release-date order, no "new releases" claim).
- Grid: 4 columns at >=1280, 3 at 1024, 2 below. Two-line title clamp.
- Prerender the first hero, H1, and price into `dist/index.html`.
- Footer: four columns (Explore, Library, Data, About), price timestamp, prices
  disclaimer, back-to-top.

### Browse

- Sticky 240 px filter rail at >=1024. Sticky toolbar with result count, sort,
  active chips, "Clear all".
- Collapse genres to 8 + "Show all". Styled 44 px checkbox rows.
- Load more: 36 initial, +36 per click. Mobile keeps the filter sheet and shows
  chips below the toolbar.
- Sync filters to query params when cheap; otherwise defer.

## Phase 3 - Detail, Wishlist, Header

### Detail

- Consolidate to Overview (about + wiki extract), Gameplay (features + wiki
  gameplay), Requirements, Reception (Metacritic + awards), Price history, Media.
- Sticky compact sidebar: 240 px cover, price, Metacritic, wishlist CTA, quick
  facts. Collapses under the hero on mobile.
- Prerender hero, title, price, and meta into each `/game/<slug>.html`.
- Price history: "Tracking since Nov 30, 2026 - 5 daily checks"; hide the chart
  below 3 priced points; fix the aria-label; add fallback history parity.
- Reception: one clearly labeled Metacritic score; remove the community implication.

### Wishlist and header

- Wishlist: 44x44 hearts, two-line titles, empty-state CTA to Browse.
- Header: active nav state, 44 px mobile targets. Search combobox and
  `aria-label="Search games"` unchanged.

## Phase 4 - Content and performance

- Fill 7 missing description sections, 6 missing videos, 8 missing wiki gameplay.
- Fix the 12 games using a portrait cover as a wide hero with deliberate crops.
- `_headers`: `/assets/*` immutable 1 year; `/opt/*` and `/covers/*` long-lived;
  `/fonts/*` 1 year; HTML revalidates.
- Generate 1200x630 OG images per game plus a branded default; stop deploying
  oversized raw PNGs.
- Click-to-load facade for the 597 kB HLS chunk.
- Per-game sitemap `lastmod`, or drop `lastmod`.

### Phase 4 results (Dec 7, 2026)

Measured on production (`gamepedia-2q9.pages.dev`, commit `cd19d9c`) at
390x844, slow 4G, 4x CPU throttle:

| Metric | Before | After |
| --- | --- | --- |
| Fortnite mobile LCP | 2,548-2,652 ms | 2,124-2,388 ms (3 runs) |
| Home mobile LCP | 2,168 ms | 1,988 ms |
| Browse mobile LCP | 2,360 ms | 2,108 ms |
| CLS | 0 | 0 |
| INP (trusted clicks) | not measured | 48-96 ms |
| Initial JS (gzip) | 85.36 kB | 85.42 kB |

- Below-fold detail sections use `content-visibility: auto`; section links
  reveal skipped sections before scrolling so targets land under the sticky
  nav.
- All 115 games have description sections, wiki gameplay, a video, and a
  1200x630 social card (116 cards including the branded default).
- Axe and overflow: 22/22 targets pass (390, 714, 781, 880, 894, 913, 1024,
  1440). Sitemap has 117 URLs and no `lastmod`. HTML revalidates; `/og/*` and
  covers cache for 7 days; hashed assets are immutable.

## Phase 5 - Hardening

- Playwright + axe smoke: 4 routes x 2 viewports.
- Lighthouse CI budgets: LCP, CLS, INP, JS <= 200 kB gzip.
- Link check and visual-regression snapshots.
- Record before/after numbers.

### Phase 5 results (Dec 8, 2026)

Build-time rendering and the first-paint pass:

- `npm run build` now runs the client build, an SSR build
  (`dist-ssr/entry-server.js`), and `scripts/prerender-pages.mjs`. The script
  writes 115 `/game/<slug>` pages plus `/browse`, `/wishlist`, and `404.html`.
- Each page embeds the catalog snapshot in `#gamepedia-data` and the rendered
  app in `#root[data-ssr-path]`. The browser hydrates only when that path
  matches the URL; unknown paths get the prerendered 404 and a client fallback.
  The app revalidates D1 after mount without flashing a loading skeleton.
- The embedded summary is sorted with `localeCompare('en-US')` and the catalog
  API uses `ORDER BY title COLLATE NOCASE`, so the D1 refresh cannot reorder the
  grid and reintroduce CLS.
- The single stylesheet is inlined into every prerendered page. The client
  module is injected after first contentful paint (with a 4 s failsafe) instead
  of being modulepreloaded, so fonts and the hero image get the first bytes.
- `font-display: fallback` avoids a late font swap on the LCP path. Home
  sections and browse cards after the first four use `content-visibility: auto`.
  Decorative `backdrop-blur` was removed; 95%-opaque surfaces remain.
- Background catalog revalidation runs in a React transition, so a tap on a
  wishlist heart is not queued behind a 115-card re-render.

Gate commands (all local, no deployment secrets):

```bash
npm run typecheck
npm run lint
npm test                 # 65 unit tests
npm run build
npm run check:links      # 117 pages, 1,030 internal refs
npm run test:e2e         # 12 tests: 8 axe/overflow (4 routes x 2) + 4 link-crawl chunks
npm run test:perf        # 3 INP scenarios, mobile, 4x CPU throttle
npm run test:visual      # 8 snapshots, generated and run on Windows
npm run lighthouse       # 3 runs each of home, browse, Fortnite
```

E2E, perf, visual, and Lighthouse start `wrangler pages dev dist` on
`127.0.0.1:4173` against seeded local D1; the remote database is untouched.
INP is enforced with Playwright Event Timing and trusted clicks (Lighthouse's
lab INP is not meaningful). LHCI gates LCP, CLS, and script transfer with
devtools mobile throttling. Visual snapshots allow a 2% pixel ratio so Windows
font rasterization differences do not fail the job; layout and content changes
move far more pixels.

Local LHCI, 390x844, mobile devtools throttling, 4x CPU, final build:

| Metric | Before final LCP pass | After | Gate |
| --- | --- | --- | --- |
| Home LCP (median) | 2,255 ms | 2,078 ms (max 2,087) | < 2,500 ms |
| Browse LCP (median) | 2,362 ms (max 2,549) | 1,939 ms (max 2,014) | < 2,500 ms |
| Fortnite LCP (median) | 2,260 ms | 2,349 ms (max 2,357) | < 2,500 ms |
| CLS | 0.001 | 0.001 | < 0.1 |
| INP (home / browse / detail) | not captured | 88-120 / 88-96 / 48-56 ms | < 200 ms |
| Initial JS (gzip) | ~86 KiB | 84.2 KiB | <= 200 KiB |

Final state: typecheck, lint, 65 unit tests, build, 1,030-link check, 12/12
e2e (8 axe/overflow targets with 0 violations at 390 and 1440, plus 4 rendered
link-crawl chunks), 3/3 INP, 8/8 visual, and 9/9 Lighthouse runs pass. CI runs
the checks in four jobs: `check` (Ubuntu), `e2e` (Ubuntu), `visual` (Windows,
matching the baseline platform), and `lighthouse` (Ubuntu).

Production is `https://gamepedia-2q9.pages.dev`, deployment alias `eea9f0d0`
(commit `ad11d8b`). Live checks: home, browse, detail, and wishlist return 200;
unknown paths return 404; a trailing slash returns 308; `/api/catalog` reads the
remote D1 catalog (115 games) without writing to it.
