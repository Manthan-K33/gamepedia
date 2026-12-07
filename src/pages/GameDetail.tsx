import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  ChevronDown,
  Gamepad2,
  Heart,
  Layers,
  Lightbulb,
  Star,
} from 'lucide-react';
import type { Game, GameSummary } from '@/lib/types';
import {
  discountPercent,
  fetchPricesUpdatedAt,
  formatPrice,
  formatSnapshotDate,
  lowestPrice,
  storeHref,
} from '@/lib/games';
import { useWishlist } from '@/lib/wishlist';
import {
  heroFit,
  heroSrcSet,
  imageSrcSet,
  isTransparentHero,
  logoHeroBackdrop,
} from '@/lib/images';
import PriceHistory from '@/components/PriceHistory';
import { SectionCard } from '@/components/SectionCard';
import {
  GameplayCard,
  MediaSection,
  RequirementsCard,
} from '@/components/GameWiki';
import { Eyebrow } from '@/components/editorial/Eyebrow';

interface GameDetailProps {
  game: Game;
  related: GameSummary[];
  seriesGames: GameSummary[];
  onOpenGame: (slug: string) => void;
  onBack: () => void;
  onFilterGenre: (genre: string) => void;
  onFilterTag: (tag: string) => void;
  onFilterPlatform: (name: string) => void;
}

interface GameHeroProps {
  game: GameSummary;
  onBack: () => void;
  onFilterGenre: (genre: string) => void;
}

function formatHours(h: number | null): string | null {
  if (h === null) return null;
  if (h === 0) return null;
  if (h < 1) return `${Math.round(h * 60)} min`;
  return `${Math.round(h)} hours`;
}

function useScrollProgress(): number {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setPct(max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return pct;
}

function useActiveSection(ids: string[]): string {
  const [active, setActive] = useState(ids[0] ?? '');
  useEffect(() => {
    const els = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '-126px 0px -55% 0px', threshold: [0.05, 0.25, 0.6] }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

function ReviewBar({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const color =
    pct >= 75 ? 'bg-emerald-400' : pct >= 50 ? 'bg-amber-400' : 'bg-rose-400';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full ${color} transition-all duration-500`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function FactRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-2 last:border-0 last:pb-0">
      <dt className="shrink-0 text-xs text-gray-400">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-white">
        {children}
      </dd>
    </div>
  );
}

function GameThumb({
  game,
  onOpen,
}: {
  game: GameSummary;
  onOpen: (slug: string) => void;
}) {
  return (
    <button
      onClick={() => onOpen(game.slug)}
      className="group overflow-hidden rounded-lg border border-white/5 bg-[#1a1a22] text-left transition-all hover:border-sky-400/40"
    >
      <img
        src={game.box_image ?? game.hero_image ?? ''}
        srcSet={imageSrcSet(game.box_image ?? game.hero_image)}
        sizes="(min-width: 1024px) 160px, 30vw"
        alt={`${game.title} cover art`}
        loading="lazy"
        decoding="async"
        className="aspect-[2/3] w-full object-contain"
      />
      <div className="p-2.5">
        <p className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-white">
          {game.title}
        </p>
        <p className="truncate text-xs text-gray-400">
          {game.genres.slice(0, 2).join(' • ')}
        </p>
      </div>
    </button>
  );
}

export function GameHero({ game, onBack, onFilterGenre }: GameHeroProps) {
  const heroArt = game.hero_image ?? '';
  const heroIsContained = heroFit(heroArt) === 'contain';
  const heroIsLogo = isTransparentHero(heroArt);
  const heroLogoBackdrop = heroIsLogo ? logoHeroBackdrop(heroArt) : undefined;
  const heroIsPoster = heroIsContained && !heroIsLogo;
  const heroIsWide = !heroIsContained && !heroIsLogo;
  const score = game.metacritic_score ?? game.rating;
  const releaseYear = game.release_date
    ? new Date(`${game.release_date}T00:00:00`).getFullYear()
    : null;

  return (
    <>
      <button
        onClick={onBack}
        className="-ml-2 mb-3 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-gray-400 transition-colors hover:text-white"
      >
        &larr; Back to browse
      </button>

      <section className="relative overflow-hidden rounded-xl border border-white/10">
        <div
          className={`relative w-full bg-[#0b0b10] ${
            heroIsPoster
              ? 'sm:h-[380px] lg:h-[420px]'
              : heroIsWide
                ? 'h-[300px] sm:h-auto sm:min-h-[240px] sm:aspect-[3.1/1]'
                : 'h-[300px] sm:h-[380px]'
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
                className="absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl saturate-150"
              />
              <div className="relative z-10 flex h-[240px] items-center justify-center px-8 pt-4 sm:hidden">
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
              <div className="absolute inset-y-3 right-0 z-10 hidden w-[34%] items-center justify-center pl-4 sm:flex lg:inset-y-0 lg:pl-6">
                <img
                  src={heroArt}
                  srcSet={heroSrcSet(heroArt)}
                  sizes="(min-width: 1280px) 420px, 34vw"
                  alt=""
                  {...({ fetchpriority: 'high' } as Record<string, string>)}
                  className="h-full w-full object-contain object-right drop-shadow-[0_22px_44px_rgba(0,0,0,0.6)]"
                />
              </div>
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
                    ? 'absolute left-0 top-0 z-10 hidden w-[min(52%,480px)] px-6 pt-6 sm:block sm:px-8 sm:pt-8'
                    : 'absolute inset-x-0 bottom-[12rem] top-0 flex items-center justify-center px-8 pt-6 sm:px-16'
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
          {heroArt && !heroIsLogo && !heroIsPoster && (
            <img
              src={heroArt}
              srcSet={heroSrcSet(heroArt)}
              sizes="(min-width: 1280px) 1216px, 100vw"
              alt=""
              {...({ fetchpriority: 'high' } as Record<string, string>)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          )}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e12] via-black/50 to-transparent" />
        {heroIsPoster && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 hidden w-[74%] bg-gradient-to-r from-[#0e0e12]/95 via-[#0e0e12]/45 to-transparent sm:block"
          />
        )}
        <div
          className={
            heroIsPoster
              ? 'relative p-6 sm:absolute sm:inset-x-0 sm:bottom-0 sm:max-w-[64%] sm:p-8'
              : 'absolute inset-x-0 bottom-0 p-6 sm:p-8'
          }
        >
          <Eyebrow>
            {game.series ? `${game.series} series` : 'Game profile'}
          </Eyebrow>
          <h1 className="mt-2 text-balance font-display text-3xl font-extrabold tracking-tight text-white sm:text-[2rem] lg:text-4xl">
            {game.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-300">
            {score !== null && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-xs font-bold text-amber-300">
                <Star className="h-3.5 w-3.5" fill="currentColor" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/80">
                  Metacritic
                </span>
                {Number(score).toFixed(0)}
                <span className="font-normal text-amber-200/60">/100</span>
              </span>
            )}
            {releaseYear && (
              <span className="text-gray-400">{releaseYear}</span>
            )}
            <span className="flex flex-wrap items-center gap-1.5">
              {game.genres.map((genre) => (
                <button
                  key={genre}
                  onClick={() => onFilterGenre(genre)}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-gray-200 transition-colors hover:bg-sky-400/20 hover:text-sky-100"
                >
                  {genre}
                </button>
              ))}
            </span>
          </div>
        </div>
      </section>
    </>
  );
}

export function GameDetailPreview({
  summary,
  onBack,
  onFilterGenre,
}: {
  summary: GameSummary;
  onBack: () => void;
  onFilterGenre: (genre: string) => void;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <GameHero game={summary} onBack={onBack} onFilterGenre={onFilterGenre} />
      <div
        className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start"
        aria-busy="true"
        aria-label="Loading game details"
      >
        <div className="space-y-4 lg:order-2">
          <div className="mx-auto h-80 w-[200px] animate-pulse rounded-xl bg-white/5 sm:w-[240px]" />
          <div className="h-44 animate-pulse rounded-xl bg-white/5" />
        </div>
        <div className="space-y-4 lg:order-1">
          <div className="h-44 animate-pulse rounded-xl bg-white/5" />
          <div className="h-80 animate-pulse rounded-xl bg-white/5" />
        </div>
      </div>
    </div>
  );
}

export default function GameDetail({
  game,
  related,
  seriesGames,
  onOpenGame,
  onBack,
  onFilterGenre,
  onFilterTag,
  onFilterPlatform,
}: GameDetailProps) {
  const prices = [...game.game_prices].sort((a, b) => {
    const pa = a.price ?? Infinity;
    const pb = b.price ?? Infinity;
    if (a.on_sale) return -1;
    if (b.on_sale) return 1;
    return pa - pb;
  });

  const cheapest = lowestPrice(game);
  const cheapestDiscount = cheapest ? discountPercent(cheapest) : null;
  const cheapestStore = cheapest?.platforms?.name ?? 'the store';
  const score = game.metacritic_score ?? game.rating;

  const releaseDate = game.release_date
    ? new Date(game.release_date + 'T00:00:00').toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const mainHours = formatHours(game.main_story_hours);
  const completionHours = formatHours(game.completionist_hours);
  const progress = useScrollProgress();
  const { has, toggle } = useWishlist();
  const wishlisted = has(game.slug);

  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchPricesUpdatedAt()
      .then((value) => {
        if (!cancelled) setPricesUpdatedAt(value);
      })
      .catch(() => {
        // Non-critical: the page still renders without the timestamp.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const features = game.features ?? [];
  const tags = game.tags ?? [];
  const awards = game.awards ?? [];
  const trivia = game.trivia ?? [];
  const gameModes = game.game_modes ?? [];
  const platformsReleased = game.platforms_released ?? [];
  const sections = useMemo(() => {
    const list: { id: string; label: string }[] = [
      { id: 'overview', label: 'Overview' },
    ];
    if (
      features.length > 0 ||
      (game.description_sections?.length ?? 0) > 0 ||
      game.wiki?.gameplay
    ) {
      list.push({ id: 'gameplay', label: 'Gameplay' });
    }
    if (game.requirements) list.push({ id: 'requirements', label: 'Requirements' });
    if (score !== null || awards.length > 0 || game.steam_reviews_label) {
      list.push({ id: 'reception', label: 'Reception' });
    }
    if (game.price_history.length > 0 || prices.length > 0) {
      list.push({ id: 'history', label: 'Prices' });
    }
    if (
      (game.videos?.length ?? 0) > 0 ||
      (game.screenshots?.length ?? 0) > 0
    ) {
      list.push({ id: 'media', label: 'Media' });
    }
    return list;
  }, [
    awards.length,
    features.length,
    game.description_sections,
    game.price_history.length,
    game.requirements,
    game.screenshots,
    game.steam_reviews_label,
    game.videos,
    game.wiki?.gameplay,
    prices.length,
    score,
  ]);

  const sectionIds = useMemo(() => sections.map((s) => s.id), [sections]);
  const activeSection = useActiveSection(sectionIds);
  const sectionNavRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = sectionNavRef.current;
    if (!container) return;
    const button = container.querySelector<HTMLElement>(
      `[data-section="${activeSection}"]`
    );
    if (!button) return;
    const left =
      button.offsetLeft - (container.clientWidth - button.offsetWidth) / 2;
    container.scrollTo({ left, behavior: 'smooth' });
  }, [activeSection]);

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // Deferred sections have estimated heights until they render. Reveal them
    // before scrolling so the target lands under the sticky section nav.
    el.closest('.deferred-sections')?.classList.add('reveal-all');
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const verifiedAt = cheapest?.updated_at ?? pricesUpdatedAt;
  const comparisonCount = prices.length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="fixed inset-x-0 top-16 z-40 h-0.5 bg-transparent">
        <div
          className="h-full bg-sky-400/80 transition-[width] duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      <GameHero game={game} onBack={onBack} onFilterGenre={onFilterGenre} />

      {sections.length > 2 && (
        <nav className="sticky top-16 z-30 -mx-4 mt-6 border-y border-white/5 bg-[#0e0e12]/95 px-4 backdrop-blur sm:-mx-6 sm:px-6">
          <div
            ref={sectionNavRef}
            className="flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {sections.map((section) => (
              <button
                key={section.id}
                data-section={section.id}
                onClick={() => jumpTo(section.id)}
                className={`shrink-0 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                  activeSection === section.id
                    ? 'bg-sky-400/15 text-sky-300'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                {section.label}
              </button>
            ))}
          </div>
        </nav>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 overflow-x-clip lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <aside className="space-y-4 lg:sticky lg:top-[126px] lg:order-2 lg:max-h-[calc(100vh-150px)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <div className="rounded-xl border border-white/10 bg-ink-800 p-4">
            <div className="relative mx-auto w-[200px] sm:w-[240px]">
              <div className="overflow-hidden rounded-lg border border-white/10 bg-ink-700">
                <img
                  src={game.box_image ?? game.hero_image ?? ''}
                  srcSet={imageSrcSet(game.box_image ?? game.hero_image)}
                  sizes="240px"
                  alt={`${game.title} cover art`}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[2/3] w-full object-contain"
                />
              </div>
              {score !== null && (
                <span className="absolute -bottom-2 left-2 rounded-md border border-amber-400/30 bg-ink-900/95 px-2 py-1 text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur">
                  Metacritic {Number(score).toFixed(0)}
                </span>
              )}
            </div>

            {cheapest && (
              <div className="mt-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                  Best price
                </p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-display text-2xl font-extrabold tracking-display text-white">
                    {formatPrice(cheapest.price, cheapest.currency)}
                  </span>
                  {cheapestDiscount !== null &&
                    cheapest.regular_price !== null && (
                      <>
                        <span className="text-sm text-gray-400 line-through">
                          {formatPrice(
                            cheapest.regular_price,
                            cheapest.currency
                          )}
                        </span>
                        <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[11px] font-bold text-emerald-950">
                          -{cheapestDiscount}%
                        </span>
                      </>
                    )}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                  at {cheapestStore}
                  {comparisonCount > 0
                    ? ` · ${comparisonCount} store${
                        comparisonCount === 1 ? '' : 's'
                      } compared`
                    : ''}
                </p>
                <a
                  href={storeHref(cheapest, game.title)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    cheapest.product_url
                      ? `Go to store: ${cheapestStore} for ${game.title}`
                      : `Search store: ${cheapestStore} for ${game.title}`
                  }
                  className="mt-3 flex min-h-11 items-center justify-center gap-1.5 rounded-md bg-emerald-400 px-4 py-2 text-sm font-bold text-emerald-950 transition-colors hover:bg-emerald-300"
                >
                  {cheapest.product_url ? 'Go to store' : 'Search store'}
                  <ArrowUpRight className="h-4 w-4" />
                </a>
                <p className="mt-2 text-[11px] text-gray-400">
                  {verifiedAt
                    ? `Verified ${formatSnapshotDate(verifiedAt)}`
                    : 'Catalog snapshot'}
                </p>
              </div>
            )}

            <button
              onClick={() => toggle(game.slug)}
              aria-pressed={wishlisted}
              className={`mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border px-3.5 py-2 text-sm font-semibold transition-colors ${
                wishlisted
                  ? 'border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'border-white/15 bg-white/[0.03] text-gray-200 hover:border-rose-300/50 hover:text-rose-200'
              }`}
            >
              <Heart
                className="h-4 w-4"
                fill={wishlisted ? 'currentColor' : 'none'}
              />
              {wishlisted ? 'In wishlist' : 'Add to wishlist'}
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-ink-800 p-4">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-gray-400">
              Quick facts
            </h2>
            <dl className="mt-2">
              {game.developer && (
                <FactRow label="Developer">{game.developer}</FactRow>
              )}
              {game.publisher && game.publisher !== game.developer && (
                <FactRow label="Publisher">{game.publisher}</FactRow>
              )}
              {releaseDate && (
                <FactRow label="Released">{releaseDate}</FactRow>
              )}
              {platformsReleased.length > 0 && (
                <FactRow label="Platforms">
                  <span className="text-xs font-medium text-gray-300">
                    {platformsReleased.join(', ')}
                  </span>
                </FactRow>
              )}
              {gameModes.length > 0 && (
                <FactRow label="Modes">
                  <span className="text-xs font-medium text-gray-300">
                    {gameModes.join(' · ')}
                  </span>
                </FactRow>
              )}
              {game.esrb_rating && (
                <FactRow label="Age rating">{game.esrb_rating}</FactRow>
              )}
              {(mainHours || completionHours) && (
                <FactRow label="Playtime">
                  <span className="text-xs font-medium text-gray-300">
                    {mainHours ?? '—'}
                    {completionHours ? ` – ${completionHours}` : ''}
                  </span>
                </FactRow>
              )}
              {game.series && (
                <FactRow label="Series">{game.series}</FactRow>
              )}
              {game.engine && <FactRow label="Engine">{game.engine}</FactRow>}
            </dl>
          </div>
        </aside>

        <div className="deferred-sections space-y-6 lg:order-1">
          <SectionCard
            id="overview"
            title="Overview"
            icon={BookOpen}
            eyebrow="The story"
          >
            <p className="mt-3 text-base leading-relaxed text-gray-200">
              {game.about ?? game.short_description}
            </p>
            {game.wiki?.extract && (
              <div className="mt-5 border-t border-white/5 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  From Wikipedia
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-300">
                  {game.wiki.extract}
                </p>
                <a
                  href={game.wiki.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-300 transition-colors hover:text-sky-200"
                >
                  Read the full article on Wikipedia
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
            {trivia.length > 0 && (
              <details className="group mt-5 border-t border-white/5 pt-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-amber-400" />
                    Did you know?
                  </span>
                  <ChevronDown className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-180" />
                </summary>
                <ul className="mt-1 space-y-2 pb-1">
                  {trivia.map((item) => (
                    <li
                      key={item}
                      className="flex gap-2 text-sm leading-relaxed text-gray-300"
                    >
                      <span aria-hidden="true" className="text-sky-400">
                        •
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </SectionCard>

          {(features.length > 0 ||
            (game.description_sections?.length ?? 0) > 0 ||
            game.wiki?.gameplay) && (
            <GameplayCard
              sections={game.description_sections ?? []}
              features={features}
              wikiGameplay={game.wiki?.gameplay}
              wikiUrl={game.wiki?.url}
              tags={tags}
              platforms={platformsReleased}
              onFilterTag={onFilterTag}
              onFilterPlatform={onFilterPlatform}
            />
          )}

          {game.requirements && (
            <RequirementsCard
              requirements={game.requirements}
              languages={game.languages ?? []}
            />
          )}

          {(score !== null ||
            awards.length > 0 ||
            game.steam_reviews_label) && (
            <SectionCard
              id="reception"
              title="Reception"
              icon={Award}
              eyebrow="The verdict"
            >
              <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
                {score !== null && (
                  <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300">
                      Metacritic
                    </p>
                    <p className="mt-1 font-display text-4xl font-extrabold tracking-display text-white">
                      {Number(score).toFixed(0)}
                      <span className="ml-1 text-sm font-normal text-gray-400">
                        /100
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-gray-400">Critic score</p>
                    <div className="mt-3">
                      <ReviewBar score={score} />
                    </div>
                  </div>
                )}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    Awards
                  </h3>
                  {awards.length > 0 ? (
                    <ul className="mt-2 space-y-2">
                      {awards.map((award) => (
                        <li
                          key={award}
                          className="flex items-start gap-2 text-sm text-gray-300"
                        >
                          <Award className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                          {award}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-gray-400">
                      No major awards recorded for this entry.
                    </p>
                  )}
                </div>
              </div>
              {game.steam_reviews_label && (
                <p className="mt-4 border-t border-white/5 pt-3 text-xs text-gray-400">
                  Steam player reviews:{' '}
                  <strong className="text-sky-200">
                    {game.steam_reviews_label}
                  </strong>
                  {typeof game.recommendations === 'number' &&
                  game.recommendations > 0
                    ? ` · ${game.recommendations.toLocaleString()} reviews`
                    : ''}
                  {typeof game.achievements === 'number' &&
                  game.achievements > 0
                    ? ` · ${game.achievements} achievements`
                    : ''}
                </p>
              )}
              {game.player_count && (
                <p className="mt-2 text-xs text-gray-400">
                  Player base:{' '}
                  <strong className="font-semibold text-gray-200">
                    {game.player_count}
                  </strong>
                </p>
              )}
              <p className="mt-2 text-[11px] text-gray-400">
                The Metacritic score aggregates critic reviews. Steam data
                reflects player reviews.
              </p>
            </SectionCard>
          )}

          {(game.price_history.length > 0 || prices.length > 0) && (
            <PriceHistory
              history={game.price_history}
              prices={prices}
              title={game.title}
            />
          )}

          {((game.videos?.length ?? 0) > 0 ||
            (game.screenshots?.length ?? 0) > 0) && (
            <MediaSection
              title={game.title}
              videos={game.videos ?? []}
              steamAppId={game.steam_app_id}
              screenshots={game.screenshots ?? []}
            />
          )}
        </div>
      </div>

      {seriesGames.length > 0 && (
        <section className="defer-render mt-10">
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-bold tracking-display text-white">
            <Layers className="h-5 w-5 text-sky-400" />
            More in the {game.series} series
          </h2>{' '}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {seriesGames.map((relatedGame) => (
              <GameThumb
                key={relatedGame.slug}
                game={relatedGame}
                onOpen={onOpenGame}
              />
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="defer-render mt-10">
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-bold tracking-display text-white">
            <Gamepad2 className="h-5 w-5 text-sky-400" />
            More like this
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {related.map((relatedGame) => (
              <GameThumb
                key={relatedGame.slug}
                game={relatedGame}
                onOpen={onOpenGame}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
