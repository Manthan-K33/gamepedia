import { describe, expect, it } from 'vitest';
import { recommendGames, similarityScore } from './recommendations';
import type { GameSummary } from './types';

function game(overrides: Partial<GameSummary>): GameSummary {
  return {
    id: overrides.slug ?? 'id',
    slug: 'id',
    title: 'Game',
    short_description: null,
    developer: null,
    publisher: null,
    release_date: null,
    genres: [],
    tags: [],
    hero_image: null,
    box_image: null,
    rating: null,
    price_display: null,
    featured: false,
    series: null,
    metacritic_score: null,
    steam_reviews_label: null,
    main_story_hours: null,
    completionist_hours: null,
    game_prices: [],
    ...overrides,
  };
}

const seed = game({
  slug: 'seed',
  title: 'Seed',
  genres: ['RPG', 'Adventure'],
  tags: ['Story Rich', 'Fantasy'],
  developer: 'Studio A',
  publisher: 'Publisher A',
  series: 'Seed Saga',
});

describe('similarityScore', () => {
  it('scores a game with no shared signals at zero', () => {
    expect(similarityScore(seed, game({ slug: 'other', genres: ['Racing'] }))).toBe(0);
  });

  it('rewards shared genres and tags', () => {
    const shared = game({
      slug: 'shared',
      genres: ['RPG'],
      tags: ['Story Rich'],
    });
    expect(similarityScore(seed, shared)).toBe(4);
  });

  it('treats the same series as the strongest signal', () => {
    const sequel = game({ slug: 'sequel', series: 'seed saga' });
    const cousin = game({ slug: 'cousin', developer: 'studio a' });
    expect(similarityScore(seed, sequel)).toBeGreaterThan(
      similarityScore(seed, cousin)
    );
  });

  it('does not recommend the seed itself', () => {
    expect(similarityScore(seed, seed)).toBe(0);
  });
});

describe('recommendGames', () => {
  it('orders by score and respects the limit', () => {
    const strong = game({ slug: 'strong', genres: ['RPG', 'Adventure'], series: 'Seed Saga' });
    const medium = game({ slug: 'medium', genres: ['RPG'] });
    const weak = game({ slug: 'weak', tags: ['Fantasy'] });
    const unrelated = game({ slug: 'unrelated', genres: ['Racing'] });

    const result = recommendGames(seed, [unrelated, weak, medium, strong], 3);
    expect(result.map((entry) => entry.slug)).toEqual([
      'strong',
      'medium',
      'weak',
    ]);
  });

  it('breaks ties with rating and then title', () => {
    const a = game({ slug: 'a', title: 'Alpha', genres: ['RPG'] });
    const b = game({ slug: 'b', title: 'Beta', genres: ['RPG'], rating: 90 });
    const c = game({ slug: 'c', title: 'Gamma', genres: ['RPG'], rating: 90 });
    expect(
      recommendGames(seed, [a, c, b], 3).map((entry) => entry.slug)
    ).toEqual(['b', 'c', 'a']);
  });
});
