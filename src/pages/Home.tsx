import { useState } from 'react';
import { ChevronLeft, ChevronRight, Star, Info } from 'lucide-react';
import type { GameSummary } from '@/lib/types';
import { formatPrice, lowestPrice } from '@/lib/games';
import { heroFit, heroSrcSet, isTransparentHero } from '@/lib/images';
import GameCard from '@/components/GameCard';

interface HomeProps {
  games: GameSummary[];
  onOpenGame: (slug: string) => void;
  onBrowse: () => void;
}

export default function Home({ games, onOpenGame, onBrowse }: HomeProps) {
  const featured = games.filter((g) => g.featured);
  const hero = featured.length > 0 ? featured : games.slice(0, 4);
  const [heroIndex, setHeroIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(18);

  if (games.length === 0) return null;

  const current = hero[heroIndex % hero.length];
  const currentDeal = lowestPrice(current);
  const heroArt = current.hero_image ?? '';
  const heroIsContained = heroFit(heroArt) === 'contain';
  const heroIsLogo = isTransparentHero(heroArt);
  const heroIsPoster = heroIsContained && !heroIsLogo;
  const heroIsWide = !heroIsContained && !heroIsLogo;
  const visible = games.slice(0, visibleCount);
  const hasMore = visibleCount < games.length;

  const goTo = (slug: string) => {
    // `heroIndex` indexes the featured list, not the full catalog.
    const idx = hero.findIndex((g) => g.slug === slug);
    if (idx >= 0) setHeroIndex(idx);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Hero */}
      <section
        className={`relative w-full overflow-hidden rounded-xl border border-white/5 ${
          heroIsWide
            ? 'h-[300px] sm:h-auto sm:min-h-[210px] sm:aspect-[3.1/1]'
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
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#e2e8f0_0%,#a8b6c6_55%,#475569_100%)]"
            />
            <div className="absolute inset-x-0 bottom-[15rem] top-0 flex items-center justify-center px-6 pt-6 sm:px-16 sm:pt-8">
              <img
                src={heroArt}
                srcSet={heroSrcSet(heroArt)}
                sizes="(min-width: 1280px) 1216px, 100vw"
                alt=""
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                className="h-full w-full object-contain"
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
          <span className="rounded bg-sky-500/20 px-2 py-1 text-xs font-bold uppercase tracking-wider text-sky-300">
            Featured
          </span>
          <h1 className="mt-3 max-w-2xl text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:mt-2 sm:text-[2rem] lg:text-4xl">
            {current.title}
          </h1>
          <p className="mt-2 flex items-center gap-3 text-sm text-gray-300">
            {current.rating !== null && (
              <span className="flex items-center gap-1 font-semibold text-amber-400">
                <Star className="h-4 w-4" fill="currentColor" />
                {Number(current.rating).toFixed(0)}
              </span>
            )}
            {current.genres.join(' • ')}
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
          } ${heroIsWide ? 'sm:top-auto sm:bottom-8 sm:right-4' : ''}`}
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

      {/* Small hero selector strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {hero.slice(0, 4).map((g) => (
          <button
            key={g.slug}
            onClick={() => goTo(g.slug)}
            aria-pressed={g.slug === current.slug}
            aria-label={`Show ${g.title} in the featured carousel`}
            className={`overflow-hidden rounded-lg border text-left transition-all ${
              g.slug === current.slug
                ? 'border-sky-400 ring-1 ring-sky-400/50'
                : 'border-white/5 opacity-70 hover:opacity-100'
            }`}
          >
            <img
              src={g.hero_image ?? ''}
              srcSet={heroSrcSet(g.hero_image)}
              sizes="(min-width: 640px) 25vw, 45vw"
              alt=""
              loading="lazy"
              decoding="async"
              className={
                isTransparentHero(g.hero_image)
                  ? 'aspect-[16/7] w-full bg-gradient-to-br from-slate-200 to-slate-500 object-contain p-2'
                  : 'aspect-[16/7] w-full object-cover object-center'
              }
            />
            <span className="block truncate px-2 py-1.5 text-xs font-semibold text-white">
              {g.title}
            </span>
          </button>
        ))}
      </div>

      {/* All games */}
      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Discover</h2>
            <p className="mt-1 text-sm text-gray-400">
              Showing {visible.length} of {games.length} games
            </p>
          </div>
          <button
            onClick={onBrowse}
            className="rounded px-3 py-1.5 text-sm font-semibold text-sky-400 transition-colors hover:bg-white/5 hover:text-sky-300"
          >
            Browse all games
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {visible.map((g) => (
            <GameCard key={g.slug} game={g} onOpen={onOpenGame} />
          ))}
        </div>
        {hasMore && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() =>
                setVisibleCount((count) => Math.min(count + 18, games.length))
              }
              className="rounded-full border border-white/10 bg-white/5 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-sky-300"
            >
              Show more games
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
