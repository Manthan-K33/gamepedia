import type {
  Game,
  GameSummary,
  Platform,
  Price,
  PriceHistoryPoint,
} from './types';

// The catalog lives in Cloudflare D1 and is served by the Pages Functions:
//   /api/catalog       summary fields for lists and search
//   /api/game/<slug>   the full wiki entry for one game
// `npm run db:seed` loads the checked-in snapshot into the database.
interface Catalog {
  generated_at: string;
  prices_updated_at?: string;
  games: GameSummary[];
  platforms: Platform[];
}

interface GameResponse {
  game: Game;
  generated_at: string;
  prices_updated_at: string;
}

let cached: Promise<Catalog> | null = null;
const gameCache = new Map<string, Promise<Game | null>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function assertCatalog(value: unknown): asserts value is Catalog {
  if (!isRecord(value)) {
    throw new Error('Catalog API returned an invalid response.');
  }
  if (!Array.isArray(value.games) || !Array.isArray(value.platforms)) {
    throw new Error('Catalog API response is missing games or platforms.');
  }
  const validGames = value.games.every(
    (game) =>
      isRecord(game) &&
      typeof game.slug === 'string' &&
      game.slug.length > 0 &&
      typeof game.title === 'string' &&
      game.title.length > 0
  );
  if (!validGames) {
    throw new Error('Catalog API returned a malformed game entry.');
  }
}

function assertGame(value: unknown): asserts value is GameResponse {
  if (!isRecord(value) || !isRecord(value.game)) {
    throw new Error('Game API returned an invalid response.');
  }
  const game = value.game;
  if (
    typeof game.slug !== 'string' ||
    game.slug.length === 0 ||
    typeof game.title !== 'string' ||
    game.title.length === 0
  ) {
    throw new Error('Game API returned a malformed game entry.');
  }
}

export function clearCatalogCache(): void {
  cached = null;
  gameCache.clear();
}

async function loadSnapshot(): Promise<Catalog> {
  const { default: snapshot } = await import('@/data/catalog.json');
  return snapshot as unknown as Catalog;
}

async function fetchCatalog(): Promise<Catalog> {
  try {
    const res = await fetch('/api/catalog');
    if (!res.ok) throw new Error(`Catalog API returned ${res.status}`);
    const data: unknown = await res.json();
    assertCatalog(data);
    return data;
  } catch (error) {
    // `vite dev` has no Pages Functions, so local development reads the snapshot.
    // Production surfaces the failure instead of hiding a broken database.
    if (import.meta.env.DEV) return loadSnapshot();
    throw error;
  }
}

function catalog(): Promise<Catalog> {
  if (!cached) {
    cached = fetchCatalog().catch((error) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

async function fetchSnapshotGame(slug: string): Promise<Game | null> {
  const snapshot = await loadSnapshot();
  const game = (snapshot.games as unknown as Game[]).find(
    (entry) => entry.slug === slug
  );
  return game
    ? normalizeGame(game, snapshot.prices_updated_at ?? snapshot.generated_at)
    : null;
}

export async function fetchGame(slug: string): Promise<Game | null> {
  const existing = gameCache.get(slug);
  if (existing) return existing;

  const request = (async () => {
    try {
      const res = await fetch(`/api/game/${encodeURIComponent(slug)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Game API returned ${res.status}`);
      const data: unknown = await res.json();
      assertGame(data);
      return normalizeGame(
        data.game,
        data.prices_updated_at ?? data.generated_at
      );
    } catch (error) {
      // Local dev has no Functions runtime; read the checked-in snapshot.
      if (import.meta.env.DEV) return fetchSnapshotGame(slug);
      throw error;
    }
  })().catch((error) => {
    gameCache.delete(slug);
    throw error;
  });

  gameCache.set(slug, request);
  return request;
}

const FALLBACK_PLATFORMS: Platform[] = [
  { id: 1, name: 'Steam', slug: 'steam', color: '#1b2838' },
  { id: 2, name: 'Epic Games Store', slug: 'epic-games-store', color: '#2a2a2a' },
  { id: 3, name: 'Xbox', slug: 'xbox', color: '#107c10' },
  { id: 4, name: 'PlayStation', slug: 'playstation', color: '#0070d1' },
  { id: 5, name: 'Nintendo Switch', slug: 'nintendo-switch', color: '#e60012' },
  { id: 6, name: 'GOG', slug: 'gog', color: '#86328c' },
];

// Timestamp of the most recent price sync (falls back to the catalog build date
// for older snapshots that predate the sync pipeline).
export async function fetchPricesUpdatedAt(): Promise<string> {
  const data = await catalog();
  return data.prices_updated_at ?? data.generated_at;
}

// Platforms whose prices scripts/sync-prices.cjs refreshes automatically.
export const AUTO_SYNCED_STORES = ['Steam', 'Nintendo Switch', 'Xbox'];

export function formatSnapshotDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

// The stored `store_url` values point at storefront home pages. A price row can
// carry a `product_url` for the exact game; when it does, "Visit" goes straight
// there. Otherwise fall back to a store search for the title.
const STORE_SEARCH: Record<string, (query: string) => string> = {
  steam: (q) => `https://store.steampowered.com/search/?term=${encodeURIComponent(q)}`,
  'epic-games-store': (q) =>
    `https://store.epicgames.com/en-US/browse?q=${encodeURIComponent(q)}`,
  xbox: (q) => `https://www.xbox.com/en-US/search?q=${encodeURIComponent(q)}`,
  playstation: (q) =>
    `https://store.playstation.com/en-us/search/${encodeURIComponent(q)}`,
  'nintendo-switch': (q) =>
    `https://www.nintendo.com/us/search/#q=${encodeURIComponent(q)}&p=1`,
  gog: (q) => `https://www.gog.com/en/games?query=${encodeURIComponent(q)}`,
};

export function storeHref(price: Price, title: string): string {
  if (price.product_url) return price.product_url;
  const platform = price.platforms;
  if (platform) {
    const build = STORE_SEARCH[platform.slug];
    if (build) return build(title);
  }
  return price.store_url ?? '#';
}

export function hasProductPage(price: Price): boolean {
  return Boolean(price.product_url);
}

export async function fetchPlatforms(): Promise<Platform[]> {
  const data = (await catalog()).platforms;
  if (!data || data.length === 0) return FALLBACK_PLATFORMS;
  return data;
}

function normalizeSeries(series: string | null | undefined): string | null {
  // The source data used "N/A" as a placeholder; treat it as "no series".
  return series && series.trim() && series.trim().toUpperCase() !== 'N/A'
    ? series.trim()
    : null;
}

function normalizePrices(prices: Price[] | null | undefined): Price[] {
  return (prices ?? []).map((price) => ({
    ...price,
    price: price.price !== null ? Number(price.price) : null,
    regular_price:
      price.regular_price !== null ? Number(price.regular_price) : null,
  }));
}

export function normalizeGameSummary(game: GameSummary): GameSummary {
  return {
    ...game,
    series: normalizeSeries(game.series),
    game_prices: normalizePrices(game.game_prices),
  };
}

/**
 * Reduces a full catalog row to the fields list views need. The build embeds
 * this shape in each prerendered page, so it must stay in sync with
 * `GameSummary` and stay small enough to inline.
 */
export function toGameSummary(game: GameSummary): GameSummary {
  const {
    id,
    slug,
    title,
    short_description,
    developer,
    publisher,
    release_date,
    genres,
    tags,
    hero_image,
    box_image,
    rating,
    price_display,
    featured,
    series,
    metacritic_score,
    steam_reviews_label,
    main_story_hours,
    completionist_hours,
    game_prices,
  } = game;

  return normalizeGameSummary({
    id,
    slug,
    title,
    short_description,
    developer,
    publisher,
    release_date,
    genres,
    tags,
    hero_image,
    box_image,
    rating,
    price_display,
    featured,
    series,
    metacritic_score,
    steam_reviews_label,
    main_story_hours,
    completionist_hours,
    game_prices,
  });
}

/**
 * The checked-in snapshot (used by `vite dev` and older fallbacks) has current
 * prices but no history rows. Treat today's snapshot as a single observation so
 * the detail page can honestly show "tracking began" instead of hiding history
 * entirely. Never invents price changes.
 */
function fallbackPriceHistory(
  game: Game,
  recordedAt?: string | null
): PriceHistoryPoint[] {
  const fallbackDate =
    recordedAt ??
    game.game_prices.find((price) => price.updated_at)?.updated_at ??
    new Date().toISOString().slice(0, 10);

  return game.game_prices
    .filter((price) => price.price !== null)
    .map((price) => ({
      platform_id: price.platform_id,
      price: price.price,
      regular_price: price.regular_price,
      on_sale: price.on_sale,
      currency: price.currency,
      recorded_at: price.updated_at ?? fallbackDate,
      platforms: price.platforms,
    }));
}

export function normalizeGame(
  game: Game,
  fallbackRecordedAt?: string | null
): Game {
  const history = Array.isArray(game.price_history)
    ? game.price_history.map((point) => ({
        ...point,
        price: point.price !== null ? Number(point.price) : null,
        regular_price:
          point.regular_price !== null ? Number(point.regular_price) : null,
      }))
    : [];

  return {
    ...game,
    series: normalizeSeries(game.series),
    game_prices: normalizePrices(game.game_prices),
    price_history:
      history.length > 0
        ? history
        : fallbackPriceHistory(game, fallbackRecordedAt),
  };
}

export async function fetchGames(): Promise<GameSummary[]> {
  const data = (await catalog()).games;
  if (!data) return [];
  return data.map(normalizeGameSummary);
}

export function lowestPrice(game: { game_prices: Price[] }): Price | null {
  // A price of 0 is a real listing ("Free"), not a missing price.
  const priced = game.game_prices.filter((p) => p.price !== null);
  if (priced.length === 0) return null;
  return priced.reduce((min, p) => (p.price! < min.price! ? p : min));
}

export function bestDeal(game: { game_prices: Price[] }): Price | null {
  const priced = game.game_prices.filter((p) => p.price !== null);
  if (priced.length === 0) return null;
  return priced.reduce((best, p) => {
    if (p.price! < best.price!) return p;
    // On a tie, surface the sale so the card can show the discount.
    if (p.price === best.price && p.on_sale && !best.on_sale) return p;
    return best;
  });
}

export function allGenres(games: GameSummary[]): string[] {
  return [...new Set(games.flatMap((g) => g.genres))].sort();
}

export function allTags(games: GameSummary[]): string[] {
  return [...new Set(games.flatMap((g) => g.tags))].sort();
}

export function formatPrice(price: number | null, currency = 'USD'): string {
  if (price === null) return 'N/A';
  if (price === 0) return 'Free';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(price);
}

export function discountPercent(p: Price): number | null {
  if (!p.on_sale || !p.price || !p.regular_price || p.regular_price === 0)
    return null;
  return Math.round((1 - p.price / p.regular_price) * 100);
}
