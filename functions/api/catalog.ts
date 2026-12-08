// GET /api/catalog — lightweight game summaries for lists and search.
// GET /api/game/<slug> — the full wiki entry for one game (see game/[slug].ts).
//
// The catalog used to return every wiki field for every game in one response
// (~1.3 MB). Lists only need card data, so this endpoint now returns summaries
// and the game page fetches its own detail on demand.

export interface D1Result<T> {
  results: T[];
}

export interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface Env {
  DB: { prepare(query: string): D1Prepared };
}

export interface GameRow {
  id: string;
  slug: string;
  title: string;
  genres: string;
  tags: string;
  features: string;
  platforms_released: string | null;
  game_modes: string | null;
  awards: string | null;
  trivia: string | null;
  featured: number;
  [key: string]: unknown;
}

interface PriceRow {
  id: string;
  game_id: string;
  platform_id: number;
  price: number | null;
  regular_price: number | null;
  currency: string;
  store_url: string | null;
  product_url: string | null;
  on_sale: number;
  updated_at: string | null;
  platform_name: string | null;
  platform_slug: string | null;
  platform_color: string | null;
  [key: string]: unknown;
}

interface HistoryRow {
  platform_id: number;
  price: number | null;
  regular_price: number | null;
  on_sale: number;
  currency: string;
  recorded_at: string;
  platform_name: string | null;
  platform_slug: string | null;
  platform_color: string | null;
}

const SUMMARY_JSON_FIELDS = ['genres', 'tags'] as const;

const FULL_JSON_FIELDS = [
  ...SUMMARY_JSON_FIELDS,
  'features',
  'platforms_released',
  'game_modes',
  'awards',
  'trivia',
  'screenshots',
  'videos',
  'requirements',
  'languages',
  'description_sections',
  'wiki',
] as const;

const SUMMARY_COLUMNS = [
  'id',
  'slug',
  'title',
  'short_description',
  'developer',
  'publisher',
  'release_date',
  'genres',
  'tags',
  'hero_image',
  'box_image',
  'rating',
  'price_display',
  'featured',
  'series',
  'metacritic_score',
  'steam_reviews_label',
  'main_story_hours',
  'completionist_hours',
].join(', ');

const CACHE_CONTROL = 'public, max-age=120, stale-while-revalidate=600';
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "frame-ancestors 'none'",
};

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string' || value === '') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function shapeGame(row: GameRow, fields: readonly string[]) {
  const game: Record<string, unknown> = {
    ...row,
    featured: Boolean(Number(row.featured)),
  };
  for (const field of fields) game[field] = parseJson(row[field]);
  delete game.created_at;
  return game;
}

export function shapeSummary(row: GameRow) {
  return shapeGame(row, SUMMARY_JSON_FIELDS);
}

export function shapeFullGame(row: GameRow) {
  return shapeGame(row, FULL_JSON_FIELDS);
}

function shapePrice(p: PriceRow) {
  return {
    id: p.id,
    platform_id: p.platform_id,
    price: p.price === null ? null : Number(p.price),
    regular_price: p.regular_price === null ? null : Number(p.regular_price),
    currency: p.currency,
    store_url: p.store_url,
    product_url: p.product_url ?? null,
    on_sale: Boolean(Number(p.on_sale)),
    updated_at: p.updated_at ?? null,
    platforms: p.platform_name
      ? {
          id: p.platform_id,
          name: p.platform_name,
          slug: p.platform_slug,
          color: p.platform_color,
        }
      : null,
  };
}

function pricesByGame(prices: PriceRow[]) {
  const byGame = new Map<string, unknown[]>();
  for (const price of prices) {
    const list = byGame.get(price.game_id) ?? [];
    list.push(shapePrice(price));
    byGame.set(price.game_id, list);
  }
  return byGame;
}

async function catalogMeta(env: Env) {
  const meta = await env.DB.prepare(
    'SELECT key, value FROM catalog_meta'
  ).all<{ key: string; value: string }>();
  const value = (key: string) => meta.results.find((m) => m.key === key)?.value;
  return {
    generated_at: value('generated_at') ?? 'unknown',
    prices_updated_at:
      value('prices_updated_at') ?? value('generated_at') ?? 'unknown',
  };
}

export async function buildCatalog(env: Env) {
  const [games, prices, platforms, meta] = await Promise.all([
    env.DB.prepare(
      `SELECT ${SUMMARY_COLUMNS} FROM games ORDER BY title COLLATE NOCASE`
    ).all<GameRow>(),
    env.DB.prepare(
      `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug, pl.color AS platform_color
       FROM game_prices p
       LEFT JOIN platforms pl ON pl.id = p.platform_id
       ORDER BY p.price`
    ).all<PriceRow>(),
    env.DB.prepare(
      'SELECT id, name, slug, color FROM platforms ORDER BY id'
    ).all<{ id: number; name: string; slug: string; color: string }>(),
    catalogMeta(env),
  ]);

  const byGame = pricesByGame(prices.results);

  return {
    generated_at: meta.generated_at,
    prices_updated_at: meta.prices_updated_at,
    games: games.results.map((game) => ({
      ...shapeSummary(game),
      game_prices: byGame.get(game.id) ?? [],
    })),
    platforms: platforms.results,
  };
}

export async function buildGame(env: Env, slug: string) {
  const [game, prices, history, meta] = await Promise.all([
    env.DB.prepare('SELECT * FROM games WHERE slug = ?').bind(slug).all<GameRow>(),
    env.DB.prepare(
      `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug, pl.color AS platform_color
       FROM game_prices p
       LEFT JOIN platforms pl ON pl.id = p.platform_id
       WHERE p.game_id = (SELECT id FROM games WHERE slug = ?)
       ORDER BY p.price`
    )
      .bind(slug)
      .all<PriceRow>(),
    env.DB.prepare(
      `SELECT h.platform_id, h.price, h.regular_price, h.on_sale, h.currency,
              h.recorded_at, pl.name AS platform_name, pl.slug AS platform_slug,
              pl.color AS platform_color
       FROM price_history h
       LEFT JOIN platforms pl ON pl.id = h.platform_id
       WHERE h.game_id = (SELECT id FROM games WHERE slug = ?)
         AND h.recorded_at >= date('now', '-180 days')
       ORDER BY h.platform_id, h.recorded_at`
    )
      .bind(slug)
      .all<HistoryRow>()
      .catch(() => ({ results: [] as HistoryRow[] })),
    catalogMeta(env),
  ]);

  const row = game.results[0];
  if (!row) return null;

  return {
    generated_at: meta.generated_at,
    prices_updated_at: meta.prices_updated_at,
    game: {
      ...shapeFullGame(row),
      game_prices: prices.results.map(shapePrice),
      price_history: history.results.map((point) => ({
        platform_id: Number(point.platform_id),
        price: point.price === null ? null : Number(point.price),
        regular_price:
          point.regular_price === null ? null : Number(point.regular_price),
        on_sale: Boolean(Number(point.on_sale)),
        currency: point.currency,
        recorded_at: point.recorded_at,
        platforms: point.platform_name
          ? {
              id: Number(point.platform_id),
              name: point.platform_name,
              slug: point.platform_slug,
              color: point.platform_color,
            }
          : null,
      })),
    },
  };
}

function json(payload: unknown, status: number, extra: Record<string, string>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

export async function respondCatalog(
  request: Request,
  env: Env
): Promise<Response> {
  try {
    const payload = await buildCatalog(env);
    const etag = `W/"catalog-${payload.generated_at}-${payload.prices_updated_at}"`;

    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          etag,
          'cache-control': CACHE_CONTROL,
          ...SECURITY_HEADERS,
        },
      });
    }

    return json(payload, 200, { etag, 'cache-control': CACHE_CONTROL });
  } catch (error) {
    console.error('catalog: failed to build response', error);
    return json(
      { error: 'Catalog temporarily unavailable' },
      500,
      { 'cache-control': 'no-store' }
    );
  }
}

export async function respondGame(
  request: Request,
  env: Env,
  slug: string
): Promise<Response> {
  try {
    const payload = await buildGame(env, slug);
    if (!payload) {
      return json(
        { error: 'Game not found' },
        404,
        { 'cache-control': 'public, max-age=60' }
      );
    }

    const etag = `W/"game-${slug}-${payload.generated_at}-${payload.prices_updated_at}"`;
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          etag,
          'cache-control': CACHE_CONTROL,
          ...SECURITY_HEADERS,
        },
      });
    }

    return json(payload, 200, { etag, 'cache-control': CACHE_CONTROL });
  } catch (error) {
    console.error(`game ${slug}: failed to build response`, error);
    return json(
      { error: 'Game temporarily unavailable' },
      500,
      { 'cache-control': 'no-store' }
    );
  }
}

export async function onRequestGet({
  request,
  env,
}: {
  request: Request;
  env: Env;
}): Promise<Response> {
  return respondCatalog(request, env);
}

// HEAD lets uptime checks and caches validate the endpoint without downloading
// the body. The body is stripped, but status and headers are preserved.
export async function onRequestHead(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const response = await onRequestGet(context);
  return new Response(null, {
    status: response.status,
    headers: response.headers,
  });
}
