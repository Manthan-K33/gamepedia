import { describe, expect, it } from 'vitest';
import {
  bestDeal,
  discountPercent,
  formatPrice,
  lowestPrice,
  normalizeGame,
  storeHref,
} from './games';
import type { Game, Price } from './types';

const steam = {
  id: 1,
  name: 'Steam',
  slug: 'steam',
  color: '#1b2838',
};

function price(overrides: Partial<Price> = {}): Price {
  return {
    id: 'price-1',
    platform_id: 1,
    price: 10,
    regular_price: 10,
    currency: 'USD',
    store_url: 'https://store.steampowered.com/',
    product_url: null,
    on_sale: false,
    updated_at: null,
    platforms: steam,
    ...overrides,
  };
}

function game(prices: Price[]): Game {
  return { game_prices: prices } as unknown as Game;
}

describe('lowestPrice', () => {
  it('returns the cheapest priced listing', () => {
    const result = lowestPrice(
      game([price({ id: 'a', price: 30 }), price({ id: 'b', price: 10 })])
    );
    expect(result?.id).toBe('b');
  });

  it('treats zero as a real price', () => {
    const result = lowestPrice(
      game([price({ id: 'paid', price: 20 }), price({ id: 'free', price: 0 })])
    );
    expect(result?.id).toBe('free');
  });

  it('ignores listings without a price', () => {
    const result = lowestPrice(
      game([price({ id: 'missing', price: null }), price({ id: 'known', price: 15 })])
    );
    expect(result?.id).toBe('known');
  });

  it('returns null when nothing is priced', () => {
    expect(lowestPrice(game([price({ price: null })]))).toBeNull();
    expect(lowestPrice(game([]))).toBeNull();
  });
});

describe('bestDeal', () => {
  it('returns the cheapest listing, sale or not', () => {
    const result = bestDeal(
      game([
        price({ id: 'normal', price: 20 }),
        price({ id: 'sale', price: 8, regular_price: 20, on_sale: true }),
      ])
    );
    expect(result?.id).toBe('sale');
  });

  it('does not hide a cheaper regular price behind a sale', () => {
    const result = bestDeal(
      game([
        price({ id: 'normal', price: 5 }),
        price({ id: 'sale', price: 8, regular_price: 20, on_sale: true }),
      ])
    );
    expect(result?.id).toBe('normal');
  });

  it('prefers the sale listing on a price tie', () => {
    const result = bestDeal(
      game([
        price({ id: 'normal', price: 10 }),
        price({ id: 'sale', price: 10, regular_price: 20, on_sale: true }),
      ])
    );
    expect(result?.id).toBe('sale');
  });

  it('falls back to the lowest price without a sale', () => {
    const result = bestDeal(
      game([price({ id: 'high', price: 40 }), price({ id: 'low', price: 20 })])
    );
    expect(result?.id).toBe('low');
  });
});

describe('discountPercent', () => {
  it('calculates the sale discount', () => {
    expect(
      discountPercent(
        price({ price: 5, regular_price: 20, on_sale: true })
      )
    ).toBe(75);
  });

  it('returns null without a sale or a usable regular price', () => {
    expect(discountPercent(price({ price: 5, regular_price: 20 }))).toBeNull();
    expect(
      discountPercent(
        price({ price: 5, regular_price: 0, on_sale: true })
      )
    ).toBeNull();
  });
});

describe('formatPrice', () => {
  it('formats free and missing prices', () => {
    expect(formatPrice(0)).toBe('Free');
    expect(formatPrice(null)).toBe('N/A');
  });

  it('formats a USD amount', () => {
    expect(formatPrice(19.99)).toBe('$19.99');
  });
});

describe('normalizeGame', () => {
  it('derives one observation per priced store when history is missing', () => {
    const game = normalizeGame(
      {
        game_prices: [
          price({ id: 'paid', price: 20 }),
          price({ id: 'free', price: 0, platform_id: 3, platforms: { ...steam, id: 3, name: 'Xbox' } }),
          price({ id: 'missing', price: null }),
        ],
        price_history: [],
      } as unknown as Game,
      '2026-12-05T14:32:03.694Z'
    );

    expect(game.price_history).toHaveLength(2);
    expect(game.price_history[0]).toMatchObject({
      platform_id: 1,
      price: 20,
      recorded_at: '2026-12-05T14:32:03.694Z',
    });
    expect(game.price_history[1].price).toBe(0);
  });

  it('keeps a real history untouched', () => {
    const history = [
      {
        platform_id: 1,
        price: 15,
        regular_price: 20,
        on_sale: true,
        currency: 'USD',
        recorded_at: '2026-12-01',
        platforms: steam,
      },
    ];
    const game = normalizeGame(
      { game_prices: [price()], price_history: history } as unknown as Game,
      '2026-12-05'
    );

    expect(game.price_history).toEqual(history);
  });
});

describe('storeHref', () => {
  it('prefers an exact product page', () => {
    expect(
      storeHref(price({ product_url: 'https://example.com/game' }), 'Hades')
    ).toBe('https://example.com/game');
  });

  it('falls back to a store search', () => {
    expect(storeHref(price(), 'Hades')).toBe(
      'https://store.steampowered.com/search/?term=Hades'
    );
    expect(storeHref(price(), 'A & B')).toBe(
      'https://store.steampowered.com/search/?term=A%20%26%20B'
    );
  });

  it('uses the stored store URL when the platform is unknown', () => {
    expect(
      storeHref(
        price({ platforms: null, store_url: 'https://store.example/' }),
        'Hades'
      )
    ).toBe('https://store.example/');
  });
});
