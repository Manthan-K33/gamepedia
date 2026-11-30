import { useEffect, useMemo, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Home from '@/pages/Home';
import Browse from '@/pages/Browse';
import GameDetail from '@/pages/GameDetail';
import type { Filters, Game, Platform } from '@/lib/types';
import { clearCatalogCache, fetchGames, fetchPlatforms } from '@/lib/games';
import { gamePath, legacyHashPath, parseRoute, type Route } from '@/lib/routes';
import { applySeo, gameSeo } from '@/lib/seo';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from '@/lib/site';

function initialRoute(): Route {
  const legacy = legacyHashPath(window.location.hash);
  if (legacy) window.history.replaceState({}, '', legacy);
  return parseRoute(window.location.pathname);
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

export default function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const [games, setGames] = useState<Game[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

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
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [gameData, platformData] = await Promise.all([
          fetchGames(),
          fetchPlatforms(),
        ]);
        if (!cancelled) {
          setGames(gameData);
          setPlatforms(platformData);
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

  const retry = () => {
    clearCatalogCache();
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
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

  const activeGame = useMemo(
    () =>
      route.name === 'game'
        ? games.find((game) => game.slug === route.slug)
        : undefined,
    [route, games]
  );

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

    if (route.name === 'game' && activeGame) {
      applySeo(gameSeo(activeGame));
      return;
    }

    if (route.name === 'game') {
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
        path: '/browse/',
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
  }, [route, activeGame, loading, error, games.length]);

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
              <div className="aspect-[3/4] animate-pulse bg-white/5" />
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
      const related = games
        .filter(
          (g) =>
            g.slug !== game.slug &&
            g.genres.some((gen) => game.genres.includes(gen))
        )
        .slice(0, 5);
      const seriesGames = game.series
        ? games
            .filter(
              (g) =>
                g.slug !== game.slug &&
                g.series !== null &&
                g.series === game.series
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
    } else {
      content = (
        <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
          <p className="text-lg font-semibold text-white">Game not found</p>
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
  } else if (route.name === 'notfound') {
    content = (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6">
        <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold text-white">Page not found</h1>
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
      <Home games={games} onOpenGame={openGame} onBrowse={goBrowse} />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0e0e12] font-sans text-white">
      <Header
        route={
          route.name === 'browse'
            ? '/browse'
            : route.name === 'notfound'
              ? '/notfound'
              : '/'
        }
        onNavigate={navigate}
        games={games}
        search={filters.search}
        onSearch={searchChanged}
      />
      <main className="flex-1">{content}</main>
      <Footer />
    </div>
  );
}
