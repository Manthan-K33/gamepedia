import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Home from '@/pages/Home';
import Browse from '@/pages/Browse';
import GameDetail, { GameDetailPreview } from '@/pages/GameDetail';
import Wishlist from '@/pages/Wishlist';
import type { Filters, Game, GameSummary, Platform } from '@/lib/types';
import {
  clearCatalogCache,
  fetchGame,
  fetchGames,
  fetchPlatforms,
} from '@/lib/games';
import { gamePath, legacyHashPath, parseRoute, type Route } from '@/lib/routes';
import { recommendGames } from '@/lib/recommendations';
import { applySeo, gameSeo } from '@/lib/seo';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from '@/lib/site';

function initialRoute(path?: string): Route {
  if (path) return parseRoute(path);
  const legacy = legacyHashPath(window.location.hash);
  if (legacy) window.history.replaceState({}, '', legacy);
  return parseRoute(window.location.pathname);
}

/** Catalog data embedded by the build so the first paint matches the DOM. */
export interface AppInitialData {
  generated_at: string;
  prices_updated_at?: string;
  games: GameSummary[];
  platforms: Platform[];
}

interface AppProps {
  /** The path used by the server render; the browser supplies its own. */
  initialPath?: string;
  /** Preloaded catalog from the prerendered page, if there is one. */
  initialData?: AppInitialData | null;
}

const DEFAULT_FILTERS: Filters = {
  search: '',
  genres: [],
  tags: [],
  platforms: [],
  maxPrice: null,
  onSaleOnly: false,
  freeOnly: false,
  sort: 'relevance',
};

interface DetailState {
  slug: string;
  game: Game | null;
  loading: boolean;
  error: string | null;
}

export default function App({ initialPath, initialData = null }: AppProps = {}) {
  const [route, setRoute] = useState<Route>(() => initialRoute(initialPath));
  const [games, setGames] = useState<GameSummary[]>(
    () => initialData?.games ?? []
  );
  const [platforms, setPlatforms] = useState<Platform[]>(
    () => initialData?.platforms ?? []
  );
  const [loading, setLoading] = useState(initialData === null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const isFirstRoute = useRef(true);
  const hasInitialData = useRef(initialData !== null);

  // Effects only run after hydration commits, so this marks the point where
  // controls are interactive. End-to-end and interaction tests wait on it.
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);

  // Move focus into the page on client-side navigation so keyboard and screen
  // reader users do not stay on a control that may have unmounted.
  useEffect(() => {
    if (isFirstRoute.current) {
      isFirstRoute.current = false;
      return;
    }
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [route]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
      window.scrollTo(0, 0);
    };
    const onHashChange = () => {
      // Legacy links (`#/game/slug`) are rewritten in place, not reloaded.
      const legacy = legacyHashPath(window.location.hash);
      if (!legacy) return;
      window.history.replaceState({}, '', legacy);
      setRoute(parseRoute(legacy));
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Prerendered pages already have content; revalidate in place instead of
    // flashing the loading skeleton while D1 responds.
    if (!hasInitialData.current) setLoading(true);
    setError(null);
    (async () => {
      try {
        const [gameData, platformData] = await Promise.all([
          fetchGames(),
          fetchPlatforms(),
        ]);
        if (!cancelled) {
          // The prerendered catalog is already on screen; revalidation is
          // background work. A transition lets taps and clicks run before the
          // full card tree re-renders, keeping INP low.
          if (hasInitialData.current) {
            startTransition(() => {
              setGames(gameData);
              setPlatforms(platformData);
            });
          } else {
            setGames(gameData);
            setPlatforms(platformData);
          }
        }
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error ? e.message : 'Something went wrong loading games.'
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    if (route.name !== 'game') {
      setDetail(null);
      return;
    }

    const slug = route.slug;
    setDetail({ slug, game: null, loading: true, error: null });
    fetchGame(slug)
      .then((game) => {
        if (!cancelled) {
          setDetail({ slug, game, loading: false, error: null });
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setDetail({
            slug,
            game: null,
            loading: false,
            error:
              e instanceof Error
                ? e.message
                : 'Something went wrong loading this game.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route, detailReloadKey]);

  const retry = () => {
    clearCatalogCache();
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const retryDetail = () => {
    setDetail(null);
    setDetailReloadKey((key) => key + 1);
  };

  const navigate = (path: string) => {
    if (path === '-1') {
      window.history.back();
      return;
    }
    const normalize = (value: string) =>
      value.length > 1 ? value.replace(/\/+$/, '') : value;
    if (normalize(window.location.pathname) === normalize(path)) return;
    window.history.pushState({}, '', path);
    setRoute(parseRoute(path));
    window.scrollTo(0, 0);
  };

  const openGame = (slug: string) => navigate(gamePath(slug));

  const openWithFilters = (patch: Partial<Filters>) => {
    setFilters({ ...DEFAULT_FILTERS, ...patch });
    navigate('/browse');
  };

  const filterByPlatform = (label: string) => {
    const norm = label.toLowerCase();
    const exact = platforms.find((p) => p.name.toLowerCase() === norm);
    if (exact) {
      openWithFilters({ platforms: [exact.id] });
      return;
    }
    // Console names ("PlayStation 4/5") map to their storefront ("PlayStation").
    const fuzzy = platforms.filter((p) => {
      const name = p.name.toLowerCase();
      return norm.includes(name) || name.includes(norm);
    });
    if (fuzzy.length > 0) {
      openWithFilters({ platforms: fuzzy.map((p) => p.id) });
      return;
    }
    // "PC" spans several storefronts.
    if (/^pc\b/i.test(label)) {
      const pcStores = platforms.filter((p) =>
        ['steam', 'epic games store', 'gog'].includes(p.name.toLowerCase())
      );
      if (pcStores.length > 0) {
        openWithFilters({ platforms: pcStores.map((p) => p.id) });
        return;
      }
    }
    openWithFilters({ search: label });
  };

  const searchChanged = (value: string) => {
    setFilters((f) => ({ ...f, search: value }));
  };

  const goBrowse = () => navigate('/browse');

  const activeSummary = useMemo(
    () =>
      route.name === 'game'
        ? games.find((game) => game.slug === route.slug)
        : undefined,
    [route, games]
  );

  const activeGame =
    detail && route.name === 'game' && detail.slug === route.slug
      ? detail.game
      : null;

  useEffect(() => {
    if (loading) return;

    if (error) {
      applySeo({
        title: 'Game library unavailable — GamePedia',
        description: 'The game catalog could not be loaded. Please try again.',
        path: '/',
        noindex: true,
      });
      return;
    }

    if (route.name === 'game') {
      const game = activeGame ?? activeSummary;
      if (game) {
        applySeo(gameSeo(game));
        return;
      }
      // Keep the previous metadata while the detail request is in flight; only
      // declare "not found" once the request has actually finished.
      if (detail?.slug === route.slug && detail.loading) return;
      applySeo({
        title: 'Game not found — GamePedia',
        description: 'This game is not in the GamePedia catalog.',
        path: '/',
        noindex: true,
      });
      return;
    }

    if (route.name === 'browse') {
      applySeo({
        title: `Browse ${games.length} Games — GamePedia`,
        description: `Browse ${games.length} games by genre, platform, price, and rating. Compare live store prices and find your next game.`,
        path: '/browse',
      });
      return;
    }

    if (route.name === 'wishlist') {
      applySeo({
        title: 'Your Wishlist — GamePedia',
        description:
          'Games you saved on this device, with current store prices and discounts.',
        path: '/wishlist',
        noindex: true,
      });
      return;
    }

    if (route.name === 'notfound') {
      applySeo({
        title: 'Page not found — GamePedia',
        description: 'The page you are looking for does not exist.',
        path: '/',
        noindex: true,
      });
      return;
    }

    applySeo({
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      path: '/',
    });
  }, [route, activeGame, activeSummary, detail, loading, error, games.length]);

  let content: React.ReactNode;
  if (loading) {
    content = (
      <div
        className="mx-auto max-w-7xl px-4 py-10 sm:px-6"
        aria-busy="true"
        aria-label="Loading games"
      >
        <div className="h-8 w-52 animate-pulse rounded bg-white/10" />
        <div className="mt-3 h-4 w-72 max-w-full animate-pulse rounded bg-white/5" />
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-lg border border-white/5 bg-[#1a1a22]"
            >
              <div className="aspect-[2/3] animate-pulse bg-white/5" />
              <div className="space-y-2 p-3">
                <div className="h-3 w-4/5 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (error) {
    content = (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
        <p className="text-lg font-semibold text-white">
          We couldn't load the game library
        </p>
        <p className="mt-2 text-sm text-gray-400">{error}</p>
        <button
          onClick={retry}
          className="mt-6 rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
        >
          Try again
        </button>
      </div>
    );
  } else if (route.name === 'game') {
    const game = activeGame;
    if (game) {
      const seed = activeSummary ?? game;
      const related = recommendGames(seed, games, 5);
      const seriesGames = seed.series
        ? games
            .filter(
              (g) =>
                g.slug !== seed.slug &&
                g.series !== null &&
                g.series === seed.series
            )
            .slice(0, 5)
        : [];
      content = (
        <GameDetail
          game={game}
          related={related}
          seriesGames={seriesGames}
          onOpenGame={openGame}
          onBack={() => navigate('-1')}
          onFilterGenre={(genre) => openWithFilters({ genres: [genre] })}
          onFilterTag={(tag) => openWithFilters({ tags: [tag] })}
          onFilterPlatform={filterByPlatform}
        />
      );
    } else if (!detail || detail.slug !== route.slug || detail.loading) {
      content = activeSummary ? (
        <GameDetailPreview
          summary={activeSummary}
          onBack={() => navigate('-1')}
          onFilterGenre={(genre) => openWithFilters({ genres: [genre] })}
        />
      ) : (
        <div
          className="mx-auto max-w-7xl px-4 py-6 sm:px-6"
          aria-busy="true"
          aria-label="Loading game"
        >
          <div className="h-4 w-16 animate-pulse rounded bg-white/5" />
          <div className="mt-4 h-[300px] animate-pulse rounded-xl bg-white/5 sm:h-[380px]" />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              <div className="h-40 animate-pulse rounded-lg bg-white/5" />
              <div className="h-64 animate-pulse rounded-lg bg-white/5" />
            </div>
            <div className="hidden h-96 animate-pulse rounded-lg bg-white/5 lg:block" />
          </div>
        </div>
      );
    } else if (detail.error) {
      content = (
        <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
          <p className="text-lg font-semibold text-white">
            We couldn't load this game
          </p>
          <p className="mt-2 text-sm text-gray-400">{detail.error}</p>
          <button
            onClick={retryDetail}
            className="mt-6 rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
          >
            Try again
          </button>
        </div>
      );
    } else {
      content = (
        <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
          <p className="text-lg font-semibold text-white">Game not found</p>
          <p className="mt-2 text-sm text-gray-400">
            This game is not in the GamePedia catalog yet.
          </p>
          <button
            onClick={goBrowse}
            className="mt-6 rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
          >
            Browse all games
          </button>
        </div>
      );
    }
  } else if (route.name === 'browse') {
    content = (
      <Browse
        games={games}
        platforms={platforms}
        filters={filters}
        onFiltersChange={setFilters}
        onOpenGame={openGame}
      />
    );
  } else if (route.name === 'wishlist') {
    content = (
      <Wishlist games={games} onOpenGame={openGame} onBrowse={goBrowse} />
    );
  } else if (route.name === 'notfound') {
    content = (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
        <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
          404
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">Page not found</h1>
        <p className="mt-2 text-sm text-gray-400">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            onClick={goBrowse}
            className="rounded-md bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
          >
            Browse all games
          </button>
          <button
            onClick={() => navigate('/')}
            className="rounded-md border border-white/15 px-5 py-2.5 text-sm font-bold text-white hover:border-white/30"
          >
            Go home
          </button>
        </div>
      </div>
    );
  } else {
    content = (
      <Home
        games={games}
        onOpenGame={openGame}
        onBrowse={goBrowse}
        onBrowseFilters={openWithFilters}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0e0e12] font-sans text-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-sky-400 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-slate-950"
      >
        Skip to content
      </a>
      <Header
        route={
          route.name === 'browse'
            ? '/browse'
            : route.name === 'wishlist'
              ? '/wishlist'
              : route.name === 'notfound'
                ? '/notfound'
                : route.name === 'game'
                  ? gamePath(route.slug)
                  : '/'
        }
        onNavigate={navigate}
        games={games}
        search={filters.search}
        onSearch={searchChanged}
      />
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {content}
      </main>
      {!loading && (
        <Footer
          onNavigate={navigate}
          onBrowseFilters={openWithFilters}
          gameCount={games.length}
        />
      )}
    </div>
  );
}
