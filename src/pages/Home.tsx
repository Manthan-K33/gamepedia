import { useState } from 'react';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import type { Filters, GameSummary } from '@/lib/types';
import { discountPercent, formatPrice, lowestPrice } from '@/lib/games';
import { heroFit, heroSrcSet, isTransparentHero, logoHeroBackdrop } from '@/lib/images';
import GameCard from '@/components/GameCard';
import { EditorialCard } from '@/components/editorial/EditorialCard';
import { SectionHeader } from '@/components/editorial/SectionHeader';

interface HomeProps {
  games: GameSummary[];
  onOpenGame: (slug: string) => void;
  onBrowse: () => void;
  onBrowseFilters: (patch: Partial<Filters>) => void;
}

function bestDiscount(game: GameSummary): number {
  return game.game_prices.reduce((max, price) => {
    const value = discountPercent(price);
    return value !== null && value > max ? value : max;
  }, 0);
}

function ViewAll({
  onClick,
  label = 'View all',
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex items-center gap-1 text-sm font-semibold text-sky-400 transition-colors hover:text-sky-300"
    >
      {label}
      <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

export default function Home({
  games,
  onOpenGame,
  onBrowse,
  onBrowseFilters,
}: HomeProps) {
  const featured = games.filter((g) => g.featured);
  const hero = featured.length > 0 ? featured : games.slice(0, 4);
  const [heroIndex, setHeroIndex] = useState(0);

  if (games.length === 0) return null;

  const current = hero[heroIndex % hero.length];
  const currentDeal = lowestPrice(current);
  const heroArt = current.hero_image ?? '';
  const heroIsContained = heroFit(heroArt) === 'contain';
  const heroIsLogo = isTransparentHero(heroArt);
  const heroLogoBackdrop = heroIsLogo ? logoHeroBackdrop(heroArt) : undefined;
  const heroIsPoster = heroIsContained && !heroIsLogo;
  const heroIsWide = !heroIsContained && !heroIsLogo;

  const heroSlugs = new Set(hero.map((g) => g.slug));
  const railSlugs = [
    'elden-ring',
    'forza-horizon-5',
    'ghost-of-tsushima',
    'hollow-knight',
  ];
  const railGames = railSlugs
    .map((slug) => games.find((game) => game.slug === slug))
    .filter((game): game is GameSummary => Boolean(game));

  const editorsPicks = games
    .filter((g) => !heroSlugs.has(g.slug))
    .sort(
      (a, b) =>
        (b.metacritic_score ?? 0) - (a.metacritic_score ?? 0) ||
        a.title.localeCompare(b.title)
    )
    .slice(0, 8);

  const seen = new Set([
    ...heroSlugs,
    ...editorsPicks.map((game) => game.slug),
  ]);

  const priceDrops = games
    .filter((game) => !seen.has(game.slug))
    .map((game) => ({ game, discount: bestDiscount(game) }))
    .filter((entry) => entry.discount >= 10)
    .sort((a, b) => b.discount - a.discount)
    .slice(0, 4);

  for (const entry of priceDrops) seen.add(entry.game.slug);

  const recentlyAdded = games
    .filter((game) => game.release_date && !seen.has(game.slug))
    .sort((a, b) =>
      (b.release_date ?? '').localeCompare(a.release_date ?? '')
    )
    .slice(0, 8);

  const genreCounts = new Map<string, number>();
  for (const game of games) {
    for (const genre of game.genres) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }
  }
  const topGenres = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Hero */}
      <section
        className={`relative w-full overflow-hidden rounded-xl border border-white/5 ${
          heroIsWide
            ? 'h-[300px] sm:h-auto sm:min-h-[240px] sm:aspect-[3.1/1]'
            : 'h-[380px] sm:h-[400px] lg:h-[440px]'
        }`}
      >
        {heroArt && heroIsPoster && (
          <>
            <img
              src={heroArt}
              srcSet={heroSrcSet(heroArt)}
              sizes="(min-width: 1280px) 1216px, 100vw"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl saturate-150"
            />
            <div className="absolute inset-x-0 top-0 flex h-[58%] items-center justify-center px-8 sm:hidden">
              <img
                src={heroArt}
                srcSet={heroSrcSet(heroArt)}
                sizes="100vw"
                alt=""
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                className="h-full w-full object-contain drop-shadow-2xl"
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-[4%] top-1/2 hidden h-[78%] w-[30%] -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(148,203,255,0.28)_0%,rgba(56,189,248,0.10)_45%,transparent_72%)] blur-3xl sm:block"
            />
            <div className="absolute inset-y-3 right-0 z-10 hidden w-[38%] items-center justify-center pl-4 sm:flex lg:inset-y-0 lg:pl-6">
              <img
                src={heroArt}
                srcSet={heroSrcSet(heroArt)}
                sizes="(min-width: 1280px) 460px, 38vw"
                alt=""
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                className="h-full w-full object-contain object-right drop-shadow-[0_22px_44px_rgba(0,0,0,0.6)]"
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[74%] bg-gradient-to-r from-[#0e0e12]/95 via-[#0e0e12]/45 to-transparent"
            />
          </>
        )}
        {heroArt && heroIsLogo && (
          <>
            {heroLogoBackdrop ? (
              <>
                <img
                  src={heroLogoBackdrop}
                  srcSet={heroSrcSet(heroLogoBackdrop)}
                  sizes="(min-width: 1280px) 1216px, 100vw"
                  alt=""
                  aria-hidden="true"
                  {...({ fetchpriority: 'high' } as Record<string, string>)}
                  className="absolute inset-0 h-full w-full object-cover object-[68%_25%]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[linear-gradient(90deg,#0b0e15_0%,rgba(11,14,21,0.96)_22%,rgba(11,14,21,0.78)_42%,rgba(11,14,21,0.32)_64%,rgba(11,14,21,0.05)_100%)]"
                />
              </>
            ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#e2e8f0_0%,#a8b6c6_55%,#475569_100%)]"
              />
            )}
            <div
              className={
                heroLogoBackdrop
                  ? 'absolute left-0 top-0 z-10 hidden w-[min(52%,480px)] px-6 pt-6 sm:block sm:px-10 sm:pt-8 lg:pt-10'
                  : 'absolute inset-x-0 bottom-[15rem] top-0 flex items-center justify-center px-6 pt-6 sm:px-16 sm:pt-8'
              }
            >
              <img
                src={heroArt}
                srcSet={heroSrcSet(heroArt)}
                sizes={
                  heroLogoBackdrop
                    ? '(min-width: 1024px) 400px, 52vw'
                    : '(min-width: 1280px) 1216px, 100vw'
                }
                alt=""
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                className={
                  heroLogoBackdrop
                    ? 'h-auto w-full brightness-0 invert drop-shadow-[0_16px_36px_rgba(0,0,0,0.6)]'
                    : 'h-full w-full object-contain'
                }
              />
            </div>
          </>
        )}
        {heroArt && !heroIsLogo && !heroIsContained && (
          <img
            src={heroArt}
            srcSet={heroSrcSet(heroArt)}
            sizes="(min-width: 1280px) 1216px, 100vw"
            alt=""
            {...({ fetchpriority: 'high' } as Record<string, string>)}
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e12] via-black/60 to-transparent" />
        <div
          className={`absolute inset-x-0 bottom-0 p-6 pb-12 lg:p-10 ${
            heroIsPoster
              ? 'sm:max-w-[62%] sm:pb-10 lg:max-w-[60%]'
              : 'sm:pb-5'
          }`}
        >
          <span className="rounded border border-sky-300/25 bg-slate-950/70 px-2 py-1 text-xs font-bold uppercase tracking-wider text-sky-200 backdrop-blur-sm">
            Featured game
          </span>
          <h1 className="mt-3 max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:mt-2 sm:text-[2rem] lg:text-4xl">
            {current.title}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-300">
            {current.metacritic_score !== null && (
              <span className="font-semibold text-amber-400">
                Metacritic {Number(current.metacritic_score).toFixed(0)}
              </span>
            )}
            <span>{current.genres.join(' • ')}</span>
          </p>
          <p className="mt-2 hidden max-w-xl text-sm leading-relaxed text-gray-300 lg:block">
            {current.short_description}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3 sm:mt-3">
            <button
              onClick={() => onOpenGame(current.slug)}
              className="flex items-center gap-2 rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
            >
              <Info className="h-4 w-4" />
              View details
            </button>
            {currentDeal && (
              <span className="text-sm text-gray-300">
                From{' '}
                <strong className="text-white">
                  {formatPrice(currentDeal.price, currentDeal.currency)}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div
          className={`absolute right-3 top-3 z-20 hidden items-center gap-2 sm:flex ${
            heroIsPoster ? 'sm:right-[38%]' : ''
          } ${heroIsWide || heroIsLogo ? 'sm:top-auto sm:bottom-8 sm:right-4' : ''}`}
        >
          <button
            onClick={() => setHeroIndex((heroIndex - 1 + hero.length) % hero.length)}
            aria-label="Previous game"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => setHeroIndex((heroIndex + 1) % hero.length)}
            aria-label="Next game"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <div
          className={`absolute bottom-2 right-4 flex gap-1.5 ${
            heroIsPoster ? 'sm:right-[38%]' : ''
          }`}
        >
          {hero.map((g) => (
            <button
              key={g.slug}
              onClick={() => setHeroIndex(hero.indexOf(g))}
              aria-label={`Show ${g.title}`}
              className="flex h-6 w-6 items-center justify-center"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${
                  g.slug === current.slug ? 'w-6 bg-sky-400' : 'w-3 bg-white/30'
                }`}
              />
            </button>
          ))}
        </div>
      </section>

      {/* Featured rail */}
      {railGames.length > 0 && (
        <section className="mt-10 sm:mt-12">
          <SectionHeader
            eyebrow="Curated"
            title="Featured this week"
            action={<ViewAll onClick={onBrowse} label="All games" />}
          />
          <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {railGames.map((game) => (
              <EditorialCard
                key={game.slug}
                game={game}
                className="w-[85vw] shrink-0 snap-start sm:w-auto"
              />
            ))}
          </div>
        </section>
      )}

      {/* Editor's picks */}
      <section className="mt-12 sm:mt-16">
        <SectionHeader
          eyebrow="The shortlist"
          title="Editor's picks"
          description="The best-reviewed games in the library right now."
          action={
            <ViewAll
              onClick={() => onBrowseFilters({ sort: 'rating-desc' })}
            />
          }
        />
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {editorsPicks.map((game) => (
            <GameCard key={game.slug} game={game} onOpen={onOpenGame} />
          ))}
        </div>
      </section>

      {/* Price drops */}
      {priceDrops.length > 0 && (
        <section className="mt-12 sm:mt-16">
          <SectionHeader
            eyebrow="Deals"
            title="Price drops"
            description="The biggest discounts across the stores we track."
            action={
              <ViewAll
                onClick={() =>
                  onBrowseFilters({ onSaleOnly: true, sort: 'price-asc' })
                }
              />
            }
          />
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {priceDrops.map(({ game }) => (
              <GameCard key={game.slug} game={game} onOpen={onOpenGame} />
            ))}
          </div>
        </section>
      )}

      {/* Genres */}
      <section className="mt-12 sm:mt-16">
        <SectionHeader
          eyebrow="Explore"
          title="Browse by genre"
          action={<ViewAll onClick={onBrowse} label="All games" />}
        />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {topGenres.map(([genre, count]) => (
            <button
              key={genre}
              onClick={() => onBrowseFilters({ genres: [genre] })}
              aria-label={`Browse ${genre} games`}
              className="group flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-ink-800 px-4 py-3 text-left transition-colors hover:border-sky-400/40 hover:bg-ink-700"
            >
              <span className="font-display text-base font-bold text-white">
                {genre}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-gray-400">
                {count}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recently added */}
      {recentlyAdded.length > 0 && (
        <section className="mt-12 sm:mt-16">
          <SectionHeader
            eyebrow="Fresh in the library"
            title="Recently added"
            description="The newest release dates in the catalog."
            action={
              <ViewAll
                onClick={() => onBrowseFilters({ sort: 'release-desc' })}
              />
            }
          />
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {recentlyAdded.map((game) => (
              <GameCard key={game.slug} game={game} onOpen={onOpenGame} />
            ))}
          </div>
        </section>
      )}

      {/* Closing CTA */}
      <section className="mt-14 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-ink-800 via-ink-800 to-ink-700 px-6 py-10 text-center sm:mt-20 sm:px-10 sm:py-14">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">
          The full library
        </p>
        <h2 className="mx-auto mt-3 max-w-xl text-balance font-display text-2xl font-bold tracking-display text-white sm:text-3xl">
          Find your next game
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-gray-400">
          Browse all {games.length} games by genre, platform, price, and rating.
          Compare store prices before you buy.
        </p>
        <button
          onClick={onBrowse}
          className="mt-6 rounded-md bg-sky-400 px-6 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
        >
          Browse the library
        </button>
      </section>
    </div>
  );
}
