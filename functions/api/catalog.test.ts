import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  buildGame,
  respondCatalog,
  shapeSummary,
  type Env,
} from './catalog';

interface Fixture {
  game: Record<string, unknown>;
  price: Record<string, unknown>;
  history?: Record<string, unknown>;
}

function fakeEnv(fixture: Fixture) {
  const queries: string[] = [];
  const env: Env = {
    DB: {
      prepare(query: string) {
        queries.push(query);
        const statement = {
          bind() {
            return statement;
          },
          async all() {
            if (query.includes('FROM catalog_meta')) {
              return {
                results: [
                  { key: 'generated_at', value: '2026-11-30T00:00:00.000Z' },
                  { key: 'prices_updated_at', value: '2026-11-30T05:00:00.000Z' },
                ],
              };
            }
            if (query.includes('FROM price_history')) {
              return { results: fixture.history ? [fixture.history] : [] };
            }
            if (query.includes('FROM platforms')) {
              return {
                results: [
                  { id: 1, name: 'Steam', slug: 'steam', color: '#66c0f4' },
                ],
              };
            }
            if (query.includes('FROM game_prices')) {
              return { results: [fixture.price] };
            }
            if (query.includes('FROM games')) {
              return { results: [fixture.game] };
            }
            return { results: [] };
          },
        };
        return statement;
      },
    },
  };
  return { env, queries };
}

const gameRow = {
  id: 'game-1',
  slug: 'hades',
  title: 'Hades',
  short_description: 'Escape the underworld.',
  about: 'A rogue-like.',
  developer: 'Supergiant Games',
  publisher: 'Supergiant Games',
  release_date: '2020-09-17',
  genres: '["Action","RPG"]',
  tags: '["Roguelike"]',
  features: '[]',
  hero_image: '/hero.jpg',
  box_image: '/box.jpg',
  rating: 92,
  price_display: '$24.99',
  featured: 1,
  platforms_released: '["PC"]',
  game_modes: '["Single-player"]',
  esrb_rating: 'T',
  engine: 'MonoGame',
  series: null,
  metacritic_score: 93,
  steam_reviews_label: 'Overwhelmingly Positive',
  player_count: null,
  main_story_hours: 21,
  completionist_hours: 50,
  awards: '["BAFTA"]',
  trivia: '["Fact"]',
  steam_app_id: 1145360,
  screenshots: '[]',
  videos: '[]',
  requirements: '{"minimum":"...","recommended":null}',
  languages: '["English"]',
  description_sections: '[]',
  wiki: '{"title":"Hades","description":null,"url":"https://en.wikipedia.org/wiki/Hades","extract":"..."}',
  recommendations: 100,
  achievements: 49,
  created_at: '2026-01-01',
};

const priceRow = {
  id: 'price-1',
  game_id: 'game-1',
  platform_id: 1,
  price: 19.99,
  regular_price: 24.99,
  currency: 'USD',
  store_url: 'https://store.steampowered.com',
  product_url: 'https://store.steampowered.com/app/1145360/',
  on_sale: 1,
  updated_at: '2026-11-30T05:00:00.000Z',
  platform_name: 'Steam',
  platform_slug: 'steam',
  platform_color: '#66c0f4',
};

const historyRow = {
  platform_id: 1,
  price: 19.99,
  regular_price: 24.99,
  on_sale: 1,
  currency: 'USD',
  recorded_at: '2026-11-30',
  platform_name: 'Steam',
  platform_slug: 'steam',
  platform_color: '#66c0f4',
};

describe('shapeSummary', () => {
  it('parses JSON arrays and boolean flags', () => {
    const summary = shapeSummary(gameRow);
    expect(summary.genres).toEqual(['Action', 'RPG']);
    expect(summary.tags).toEqual(['Roguelike']);
    expect(summary.featured).toBe(true);
    expect(summary.created_at).toBeUndefined();
  });
});

describe('buildCatalog', () => {
  it('returns summaries with prices and leaves wiki fields out of the query', async () => {
    const { env, queries } = fakeEnv({ game: gameRow, price: priceRow });
    const catalog = await buildCatalog(env);

    expect(catalog.generated_at).toBe('2026-11-30T00:00:00.000Z');
    expect(catalog.prices_updated_at).toBe('2026-11-30T05:00:00.000Z');
    expect(catalog.games).toHaveLength(1);
    expect(catalog.games[0].genres).toEqual(['Action', 'RPG']);
    expect(catalog.games[0].game_prices[0].price).toBe(19.99);
    expect(catalog.games[0].game_prices[0].platforms?.name).toBe('Steam');

    const gameQuery = queries.find((query) => query.includes('FROM games'));
    expect(gameQuery).toContain('short_description');
    expect(gameQuery).not.toContain('wiki');
    expect(gameQuery).not.toContain('screenshots');
    expect(gameQuery).not.toContain('requirements');
  });
});

describe('buildGame', () => {
  it('returns the full entry with parsed wiki metadata and history', async () => {
    const { env } = fakeEnv({
      game: gameRow,
      price: priceRow,
      history: historyRow,
    });
    const payload = await buildGame(env, 'hades');

    expect(payload?.game.title).toBe('Hades');
    expect(payload?.game.wiki?.title).toBe('Hades');
    expect(payload?.game.awards).toEqual(['BAFTA']);
    expect(payload?.game.game_prices[0].on_sale).toBe(true);
    expect(payload?.game.price_history[0].platforms?.name).toBe('Steam');
  });

  it('returns null for an unknown slug', async () => {
    const { env } = fakeEnv({ game: gameRow, price: priceRow });
    env.DB = {
      prepare() {
        const statement = {
          bind() {
            return statement;
          },
          async all() {
            return { results: [] };
          },
        };
        return statement;
      },
    };
    expect(await buildGame(env, 'missing')).toBeNull();
  });
});

describe('respondCatalog', () => {
  it('returns an ETag and honors If-None-Match', async () => {
    const { env } = fakeEnv({ game: gameRow, price: priceRow });
    const first = await respondCatalog(new Request('https://example.com/api/catalog'), env);
    expect(first.status).toBe(200);
    const etag = first.headers.get('etag');
    expect(etag).toBeTruthy();

    const second = await respondCatalog(
      new Request('https://example.com/api/catalog', {
        headers: { 'if-none-match': etag! },
      }),
      env
    );
    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
  });
});
