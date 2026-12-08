# GamePedia — Game Wiki & Price Tracker

A browsable game wiki of 185 games: cover art, store prices, Metacritic and community
reception, playtime estimates, trivia, awards, platforms, and series links. Every game
page also has optional deeper reading — a Wikipedia overview, gameplay notes, PC
requirements, official screenshots and an embedded gameplay trailer.

Pages use clean, shareable URLs and are prerendered at build time with per-game titles,
descriptions, Open Graph tags, canonical URLs and Schema.org `VideoGame` data.

Built with React 18 + TypeScript + Vite + Tailwind. Game data lives in Cloudflare D1
(SQLite) and is served to the browser by two Pages Functions: `/api/catalog` for
lightweight card summaries and `/api/game/<slug>` for the full wiki entry.

## Stack

| Layer | Choice |
|---|---|
| UI | React 18, TypeScript, Tailwind CSS 3 |
| Build | Vite 7 |
| Data | Cloudflare D1 (`games`, `game_prices`, `price_history`, `platforms`) |
| API | Pages Functions `functions/api/catalog.ts` and `functions/api/game/[slug].ts` |
| Prices | Daily sync from Steam, Nintendo eShop and Xbox (GitHub Actions) |
| Wiki text | Wikipedia REST + Action API (CC BY-SA) |
| Media | Steam store CDN screenshots + HLS trailers (`hls.js`, lazy-loaded) |
| Routing | Clean URLs (`/browse`, `/game/:slug`, `/wishlist`), legacy hash redirects |
| SEO | Prerendered meta tags, sitemap, canonical URLs, Schema.org data |
| Hosting | Cloudflare Pages + Pages Functions |

## Local development

```sh
npm install
npm run dev            # http://localhost:5173
```

`vite dev` has no Pages Functions, so it falls back to the checked-in snapshot
`src/data/catalog.json`. To run against a real D1 binding locally:

```sh
npm run build
wrangler d1 execute game-pedia --local --file=db/schema.sql
wrangler d1 execute game-pedia --local --file=db/seed.sql
wrangler pages dev dist
```

## Database

```
db/schema.sql   tables, indexes, FKs
db/seed.sql     generated idempotent load (185 games, 510 prices)
```

Cloudflare D1 is the source of truth. `src/data/catalog.json` is the checked-in
snapshot used by `vite dev` and as the seed source for D1. There is no external
database or export step in the project.

| Command | Purpose |
|---|---|
| `npm run db:schema` | Apply the schema to remote D1 |
| `npm run db:seed` | Load `db/seed.sql` into remote D1 |
| `npm run db:seed:generate` | Regenerate `db/seed.sql` from the snapshot |
| `npm run db:migrate` | Apply missing migrations to remote D1 |
| `npm run db:query` | Interactive SQL against remote D1 |

The browser fetches `/api/catalog` for list views. It returns only the fields the
cards and filters need, and the response is cached for 120 seconds
(`stale-while-revalidate=600`). Opening a game fetches `/api/game/<slug>` for the
full wiki entry and 180 days of price history. Editing a row in D1 shows up within
the cache window; `?cb=<timestamp>` bypasses the edge cache while testing.

Schema changes on an existing database are applied from `db/migrations/`:

```sh
npm run db:migrate      # applies every migration whose column is missing
```

The wiki enrichment lives in the same `games` table as JSON columns:
`steam_app_id`, `screenshots`, `videos`, `requirements`, `languages`,
`description_sections`, `wiki`, `recommendations`, `achievements`.
`functions/api/game/[slug].ts` parses them before returning a game page; the list
endpoint does not select them.

## Wiki content and media

`scripts/enrich-games.cjs` fills the optional reading and media fields from two
public, key-free sources:

| Source | Data |
|---|---|
| Steam `appdetails` | up to 8 screenshots, 1–2 HLS trailers, PC requirements, languages, long description sections, review/achievement counts |
| Wikipedia REST + Action API | page summary, article link, and the article's Gameplay section |

```sh
npm run enrich:games                 # only games missing wiki/media data
npm run enrich:games -- --redo       # re-fetch every game
npm run enrich:games -- --slug=balatro --redo
npm run enrich:games -- --redo --skip-media   # Wikipedia text only
npm run enrich:games -- --redo --skip-wiki    # Steam media only
```

The snapshot is written after each game, so an interrupted run keeps completed
work. Re-run `db:seed:generate` and `db:seed` afterwards to publish it.

- Screenshots and trailers are hotlinked from the Steam CDN; no media is stored in
  the repository. `hls.js` is a lazy-loaded chunk used only when a trailer plays;
  Safari uses native HLS.
- `scripts/media-pins.json` supplies official media for games Steam does not sell
  (Nintendo / Xbox store images, or a Steam app id for a different platform).
- `scripts/wiki-overrides.json` pins exact Wikipedia articles when a store title
  would resolve to the wrong page.
- Wikipedia text is attributed and linked on each game page, with CC BY-SA 4.0
  noted. Media belongs to the game's publisher.
- Long text is collapsed by default ("Read more"), and the trailer loads only after
  the user presses play, so the page stays light unless the reader wants more.
- Games with no official trailer keep a "Find gameplay on YouTube" search link
  instead of a fake embed. Coverage: 185/185 games have at least one screenshot,
  184 have an embedded trailer, 183 have a Wikipedia gameplay section.

## URLs, SEO and metadata

Game pages use clean URLs (`/game/balatro`). Old `#/game/balatro` links are
rewritten to the clean form on load, so existing bookmarks keep working.

`npm run build` runs three steps:

1. `scripts/generate-sitemap.mjs` writes `public/sitemap.xml` with the home page,
   browse page, and every game.
2. Vite emits the client bundle into `dist/`.
3. `scripts/prerender-pages.mjs` writes `dist/game/<slug>.html`,
   `dist/browse.html`, `dist/wishlist.html`, and `dist/404.html` from the built
   shell. Each page gets its own title, description, Open
   Graph/Twitter tags, canonical URL and Schema.org JSON-LD; game pages include
   `VideoGame` plus a `BreadcrumbList`. The wishlist shell is `noindex` because
   its contents are stored in the browser.

The client keeps the same tags in sync during navigation (`src/lib/seo.ts`), so a
shared link and an in-app navigation show the same metadata. Cloudflare Pages
serves the prerendered flat pages at clean URLs; `public/_headers` adds security headers
and long-lived caching for hashed assets.

## Testing and CI

```sh
npm test          # Vitest: routes, API shaping, price helpers, price history,
                  # recommendations, and wishlist storage
npm run typecheck
npm run lint
npm run build
```

`.github/workflows/ci.yml` runs typecheck, lint, tests, and a production build on
every push and pull request. Dependabot checks npm and GitHub Actions weekly.

## Security and backups

The catalog API uses static prepared SQL, catches D1 failures, returns a JSON
error instead of a stack trace, supports `ETag` revalidation, and sets security
headers. `public/_headers` adds `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options`, `Permissions-Policy`, and `frame-ancestors 'none'`.

Take a D1 export before running migrations or reseeding:

```sh
wrangler d1 export game-pedia --remote --output=backup.sql
```

Migrations in `db/migrations/` are additive and applied with `npm run db:migrate`.

## Prices and store links

`game_prices.updated_at` records when each store price was last verified, and the
catalog exposes a `prices_updated_at` timestamp used by the footer and the game
page ("Prices last checked …").

`price_history` stores one point per store per day. The daily sync upserts the
current value, and a game page graphs the last 180 days with a store selector,
current price, lowest price and change since tracking began. The initial
migration seeds one point for every catalog price, so charts start immediately
and fill in as daily checks run.

`game_prices.product_url` holds the direct page for that game on the store, so
the "Visit" button on a game page opens the game itself rather than a search.
Rows without a verified page keep a "Search" link instead.

`scripts/store-link-overrides.json` pins pages that a store's public endpoints
cannot return (they are verified by hand and always win), and the Epic search
fallback uses the store's `/browse?q=` route.

| Command | Purpose |
|---|---|
| `npm run prices:resolve` | Re-resolve store product IDs into `scripts/store-ids.json` |
| `npm run prices:links` | Resolve direct product pages into `scripts/store-links.json` and the snapshot |
| `npm run prices:links:apply` | Same, then push the page URLs to remote D1 |
| `npm run prices:sync` | Fetch current prices, update the snapshot and `db/prices-sync.sql` |
| `npm run prices:apply` | Same, then push the fetched price updates to remote D1 |

Sources are public and key-free:

| Store | Endpoint |
|---|---|
| Steam | `store.steampowered.com/api/appdetails` |
| Nintendo Switch | `api.ec.nintendo.com/v1/price` |
| Xbox | `displaycatalog.mp.microsoft.com/v7.0/products` |

Epic Games Store, PlayStation and GOG do not expose a public price API, so those
rows keep their catalog snapshot and are labelled `Catalog snapshot` in the UI.

`.github/workflows/price-sync.yml` runs `npm run prices:apply` every day at 05:23
UTC. It needs two repository secrets:

| Secret | Where to get it |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* template, plus **D1 Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |

Without the secrets the workflow logs a notice and skips, leaving the site on the
last applied prices. `npm run prices:apply` works locally with `wrangler login`.

## Wishlist and recommendations

The heart button on a card or game page saves the game to a device-local wishlist
(`localStorage`, with automatic migration from the original one-key-per-game
format). `/wishlist` shows the saved games and scores the catalog against them
using shared genres, tags, studios, publishers and series. No account, email
provider or server-side session is required, which keeps the project free and
keyless. A future optional account layer can merge server entries through
`mergeWishlist()` without changing the UI.

Game pages also use the same scoring to rank "More like this" instead of showing
an unranked genre match.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server (snapshot fallback, no API) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the built output locally |
| `npm run enrich:games` | Fetch Wikipedia overviews, gameplay notes and Steam media |
| `npm run images:optimize` | Regenerate responsive WebP covers/heroes and `src/data/image-manifest.json` |
| `npm run prices:resolve` | Re-resolve store product IDs |
| `npm run prices:links` | Re-resolve direct store pages |
| `npm run prices:links:apply` | Re-resolve direct store pages and push them to D1 |
| `npm run prices:sync` | Refresh prices into the snapshot + SQL |
| `npm run prices:apply` | Refresh prices and push them to D1 |
| `npm run typecheck` | `tsc --noEmit` over the app project |
| `npm run lint` | ESLint |

## Deploying

Both the static assets and the API are deployed together. The D1 binding is declared
in `wrangler.toml`, so no dashboard configuration is needed.

### Cloudflare Pages (current production host)

```sh
npm run build
wrangler pages deploy dist --project-name gamepedia --branch main
```

First-time setup:

```sh
npm i -g wrangler
wrangler login
wrangler pages project create gamepedia --production-branch main
wrangler d1 create game-pedia            # copy the id into wrangler.toml
npm run db:schema                        # create tables
npm run db:seed                          # load the catalog
```

`wrangler pages deploy` uploads `dist/` plus the `functions/` bundle. The build
prerenders `/browse`, `/wishlist`, and every `/game/<slug>` page as flat HTML
files, so Cloudflare Pages serves them at clean extensionless URLs; `_redirects`
sends old trailing-slash links to those URLs, has no SPA fallback, and unknown
paths get the prerendered `404.html`. For Git-based continuous
deploys, connect the repository in the Cloudflare dashboard with build command
`npm run build` and output directory `dist`; keep the D1 binding in `wrangler.toml`.

### Hosting requirements

The app needs a SQLite-compatible database and a serverless function for
`/api/catalog`. This project runs entirely on Cloudflare Pages + D1 + Pages
Functions, with the binding declared in `wrangler.toml`.

## Project layout

```
src/
  App.tsx              clean routing + data loading + filter state
  components/          Header, Footer, GameCard, GameCover, GameWiki, SectionCard,
                       PriceHistory
  pages/               Home, Browse, GameDetail (wiki entry), Wishlist
  data/catalog.json    import snapshot, used by `vite dev` and as seed source
  lib/
    games.ts           API data access and price helpers
    priceHistory.ts    grouping, chart projection and change calculations
    recommendations.ts explainable similarity scoring
    wishlist.ts        device-local wishlist state and legacy migration
    routes.ts          clean-URL parser and legacy hash redirects
    seo.ts             per-route meta tags and JSON-LD
    site.ts            site-wide SEO constants
    types.ts           catalog types
functions/
  api/catalog.ts       list API + shared D1 shaping
  api/game/[slug].ts   full game entry and 180 days of price history
db/
  schema.sql           D1 schema
  seed.sql             generated catalog load
  migrations/          additive column migrations
scripts/
  generate-seed.mjs    turns the snapshot into db/seed.sql
  generate-sitemap.mjs writes public/sitemap.xml before the build
  prerender-pages.mjs  writes per-game, browse, and 404 HTML after the build
  enrich-games.cjs     fills Wikipedia text and Steam media fields
  media-pins.json      media for games Steam does not sell
  wiki-overrides.json  exact Wikipedia articles for ambiguous titles
  resolve-store-ids.cjs  maps games to Steam / Nintendo / Xbox product IDs
  resolve-store-links.cjs  resolves the direct product page on every store
  sync-prices.cjs      fetches live prices into the catalog and D1
  store-ids.json       resolved store product IDs (checked in)
  store-links.json     resolved direct product pages (checked in)
  store-link-overrides.json  hand-verified pages the store endpoints miss
public/
  covers/              served cover art
  favicon.svg          site icon
  _headers             security headers and asset caching
  robots.txt           crawler policy and sitemap reference
```

## Notes

- Every game carries the full wiki field set (reception, trivia, awards, playtime,
  engine, series, ESRB, platforms, modes); values that could not be verified stay
  empty instead of being guessed.
- Prices are synced daily for Steam, Nintendo Switch and Xbox; Epic Games Store,
  PlayStation and GOG show the catalog snapshot and are labelled that way on each
  game page. API responses cache for 120 seconds.
- "Visit" opens the exact game page on the store. When a store does not sell the
  game (or the page is delisted), the button becomes "Search" and opens the store's
  search for that title.
