import type { GameSummary } from './types';

/**
 * "More like this" ranking. Genres matter most; shared tags add a little, and
 * the same developer, publisher or series is a strong signal. The score is
 * deliberately simple and explainable so it can be tuned without a model.
 */
const WEIGHTS = {
  genre: 3,
  tag: 1,
  developer: 4,
  publisher: 2,
  series: 8,
} as const;

function overlap(a: string[] | null | undefined, b: string[] | null | undefined) {
  if (!a?.length || !b?.length) return 0;
  const set = new Set(b.map((value) => value.toLowerCase()));
  return a.reduce(
    (count, value) => count + (set.has(value.toLowerCase()) ? 1 : 0),
    0
  );
}

export function similarityScore(seed: GameSummary, candidate: GameSummary): number {
  if (seed.slug === candidate.slug) return 0;

  let score = 0;
  score += Math.min(3, overlap(seed.genres, candidate.genres)) * WEIGHTS.genre;
  score += Math.min(6, overlap(seed.tags, candidate.tags)) * WEIGHTS.tag;

  if (
    seed.developer &&
    seed.developer.toLowerCase() === candidate.developer?.toLowerCase()
  ) {
    score += WEIGHTS.developer;
  }
  if (
    seed.publisher &&
    seed.publisher.toLowerCase() === candidate.publisher?.toLowerCase()
  ) {
    score += WEIGHTS.publisher;
  }
  if (
    seed.series &&
    candidate.series &&
    seed.series.toLowerCase() === candidate.series.toLowerCase()
  ) {
    score += WEIGHTS.series;
  }

  return score;
}

export function recommendGames(
  seed: GameSummary,
  candidates: GameSummary[],
  limit = 5
): GameSummary[] {
  return candidates
    .map((game) => ({ game, score: similarityScore(seed, game) }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.game.rating ?? 0) - (a.game.rating ?? 0) ||
        a.game.title.localeCompare(b.game.title)
    )
    .slice(0, limit)
    .map((entry) => entry.game);
}
