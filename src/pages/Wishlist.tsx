import { useMemo } from 'react';
import { Heart, Sparkles } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { useWishlist } from '@/lib/wishlist';
import { similarityScore } from '@/lib/recommendations';
import GameCard from '@/components/GameCard';

interface WishlistProps {
  games: GameSummary[];
  onOpenGame: (slug: string) => void;
  onBrowse: () => void;
}

export default function Wishlist({ games, onOpenGame, onBrowse }: WishlistProps) {
  const { slugs } = useWishlist();

  const saved = useMemo(() => {
    const bySlug = new Map(games.map((game) => [game.slug, game]));
    return slugs
      .map((slug) => bySlug.get(slug))
      .filter((game): game is GameSummary => Boolean(game));
  }, [games, slugs]);

  // Aggregate the taste signals from everything on the list. Each candidate is
  // scored against the saved games, so shared genres compound across the list.
  const recommended = useMemo(() => {
    if (saved.length === 0) return [];
    const excluded = new Set(slugs);
    const totals = new Map<string, { game: GameSummary; score: number }>();

    for (const seed of saved.slice(0, 6)) {
      for (const candidate of games) {
        if (excluded.has(candidate.slug)) continue;
        const score = similarityScore(seed, candidate);
        if (score <= 0) continue;
        const entry = totals.get(candidate.slug);
        if (entry) entry.score += score;
        else totals.set(candidate.slug, { game: candidate, score });
      }
    }

    return [...totals.values()]
      .sort(
        (a, b) =>
          b.score - a.score ||
          (b.game.rating ?? 0) - (a.game.rating ?? 0) ||
          a.game.title.localeCompare(b.game.title)
      )
      .slice(0, 4)
      .map((entry) => entry.game);
  }, [games, saved, slugs]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
            <Heart className="h-4 w-4" fill="currentColor" />
            Saved games
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Your wishlist
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            {saved.length > 0
              ? `${saved.length} game${saved.length === 1 ? '' : 's'} saved on this device. Prices refresh with the catalog.`
              : 'Save games with the heart button to compare prices later.'}
          </p>
        </div>
        {saved.length > 0 && (
          <button
            onClick={onBrowse}
            className="rounded-md border border-white/10 px-4 py-2 text-sm font-semibold text-gray-300 transition-colors hover:border-sky-400/40 hover:text-white"
          >
            Add more games
          </button>
        )}
      </div>

      {saved.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-white/15 bg-[#1a1a22] px-6 py-16 text-center">
          <Heart className="mx-auto h-10 w-10 text-rose-400/70" />
          <p className="mt-4 text-lg font-semibold text-white">
            Nothing saved yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-400">
            Tap the heart on any game card or game page. Your list is stored in
            this browser, so no account is needed.
          </p>
          <button
            onClick={onBrowse}
            className="mt-6 rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
          >
            Browse games
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {saved.map((game, index) => (
            <GameCard
              key={game.slug}
              game={game}
              onOpen={onOpenGame}
              priority={index < 4}
            />
          ))}
        </div>
      )}

      {recommended.length > 0 && (
        <section className="mt-12">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-lg font-bold text-white">
                Because you saved these
              </h2>
              <p className="text-xs text-gray-400">
                Picked from shared genres, tags, and studios.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {recommended.map((game) => (
              <GameCard key={game.slug} game={game} onOpen={onOpenGame} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
