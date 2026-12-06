import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, SlidersHorizontal, X } from 'lucide-react';
import type { Filters, GameSummary, Platform, SortKey } from '@/lib/types';
import { allGenres, allTags, bestDeal } from '@/lib/games';
import { useModalFocus } from '@/lib/useModalFocus';
import GameCard from '@/components/GameCard';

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

interface BrowseProps {
  games: GameSummary[];
  platforms: Platform[];
  filters: Filters;
  onFiltersChange: (f: Filters) => void;
  onOpenGame: (slug: string) => void;
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'rating-desc', label: 'Highest rated' },
  { value: 'release-desc', label: 'Release date (newest)' },
  { value: 'release-asc', label: 'Release date (oldest)' },
  { value: 'price-asc', label: 'Price (low to high)' },
  { value: 'price-desc', label: 'Price (high to low)' },
  { value: 'title-asc', label: 'Name (A-Z)' },
];

const MAX_PRICE = 70;
const PAGE_SIZE = 24;
const GENRE_PREVIEW = 8;

function toggle<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

function FilterGroup({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <div className="border-b border-white/10 py-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-7 w-full items-center justify-between py-1 text-xs font-bold uppercase tracking-wider text-gray-400 hover:text-white"
      >
        {title}
        {open ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </button>
      {open && (
        <div id={contentId} className="mt-3 space-y-1.5">
          {children}
        </div>
      )}
    </div>
  );
}

function CheckRow({
  checked,
  onChange,
  label,
  count,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  count?: number;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-gray-300 transition-colors hover:text-white">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-ink-800 ${
          checked
            ? 'border-sky-400 bg-sky-400 text-slate-950'
            : 'border-white/20 bg-white/5 text-transparent'
        }`}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
      <span className="flex-1">{label}</span>
      {count !== undefined && (
        <span className="text-xs text-gray-400">{count}</span>
      )}
    </label>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${label} filter`}
      className="flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/25"
    >
      {label}
      <X className="h-3 w-3" aria-hidden="true" />
    </button>
  );
}

export default function Browse({
  games,
  platforms,
  filters,
  onFiltersChange,
  onOpenGame,
}: BrowseProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showAllGenres, setShowAllGenres] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [railTop, setRailTop] = useState(144);
  const filterPanelRef = useRef<HTMLElement>(null);
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Keep the desktop filter rail exactly below the sticky toolbar, whose
  // height grows when active filter chips wrap onto another line.
  useEffect(() => {
    const element = toolbarRef.current;
    if (!element) return;
    const update = () =>
      setRailTop(64 + element.getBoundingClientRect().height + 12);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useModalFocus(
    mobileFiltersOpen,
    filterPanelRef,
    () => setMobileFiltersOpen(false),
    filterCloseRef
  );

  // The sheet only exists below the desktop breakpoint; close it if the
  // viewport grows while it is open so focus and scroll are not trapped.
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = () => {
      if (media.matches) setMobileFiltersOpen(false);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters]);

  const genres = useMemo(() => allGenres(games), [games]);
  const tags = useMemo(() => allTags(games), [games]);
  const set = (patch: Partial<Filters>) =>
    onFiltersChange({ ...filters, ...patch });

  const genreCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of games)
      for (const gen of g.genres) m.set(gen, (m.get(gen) ?? 0) + 1);
    return m;
  }, [games]);

  const platformCounts = useMemo(() => {
    const m = new Map<number, number>();
    for (const g of games)
      for (const p of g.game_prices)
        m.set(p.platform_id, (m.get(p.platform_id) ?? 0) + 1);
    return m;
  }, [games]);

  const sortedGenres = useMemo(
    () =>
      [...genres].sort(
        (a, b) =>
          (genreCounts.get(b) ?? 0) - (genreCounts.get(a) ?? 0) ||
          a.localeCompare(b)
      ),
    [genres, genreCounts]
  );
  const shownGenres = showAllGenres
    ? sortedGenres
    : sortedGenres.slice(0, GENRE_PREVIEW);
  const extraSelected = filters.genres.filter(
    (genre) => !shownGenres.includes(genre)
  );
  const genreList = [...shownGenres, ...extraSelected];

  const activeFilterCount =
    (filters.search.trim().length > 0 ? 1 : 0) +
    filters.genres.length +
    filters.tags.length +
    filters.platforms.length +
    (filters.maxPrice !== null ? 1 : 0) +
    (filters.onSaleOnly ? 1 : 0) +
    (filters.freeOnly ? 1 : 0);

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = games.filter((g) => {
      if (
        q &&
        !g.title.toLowerCase().includes(q) &&
        !(g.developer ?? '').toLowerCase().includes(q) &&
        !(g.publisher ?? '').toLowerCase().includes(q) &&
        !g.tags.some((t) => t.toLowerCase().includes(q))
      )
        return false;
      if (
        filters.genres.length > 0 &&
        !filters.genres.some((gen) => g.genres.includes(gen))
      )
        return false;
      if (
        filters.tags.length > 0 &&
        !filters.tags.every((t) => g.tags.includes(t))
      )
        return false;
      if (
        filters.platforms.length > 0 &&
        !g.game_prices.some((p) => filters.platforms.includes(p.platform_id))
      )
        return false;
      const deal = bestDeal(g);
      const price = deal?.price ?? null;
      if (filters.freeOnly && price !== 0) return false;
      if (
        !filters.freeOnly &&
        filters.maxPrice !== null &&
        (price === null || price > filters.maxPrice)
      )
        return false;
      if (filters.onSaleOnly && !(deal?.on_sale ?? false)) return false;
      return true;
    });

    const priceOf = (g: GameSummary) => {
      const p = bestDeal(g)?.price;
      // Games with no price sort after every priced game.
      return p === null || p === undefined ? Number.POSITIVE_INFINITY : p;
    };

    const relevance = (g: GameSummary) => {
      if (!q) return 0;
      const title = g.title.toLowerCase();
      let score = 0;
      if (title === q) score += 1000;
      else if (title.startsWith(q)) score += 500;
      else if (title.includes(q)) score += 200;
      if ((g.developer ?? '').toLowerCase().includes(q)) score += 60;
      if ((g.publisher ?? '').toLowerCase().includes(q)) score += 40;
      if (g.genres.some((genre) => genre.toLowerCase().includes(q))) score += 20;
      if (g.tags.some((t) => t.toLowerCase().includes(q))) score += 10;
      return score;
    };

    const byTitle = (a: GameSummary, b: GameSummary) => a.title.localeCompare(b.title);

    switch (filters.sort) {
      case 'title-asc':
        list.sort(byTitle);
        break;
      case 'rating-desc':
        list.sort(
          (a, b) =>
            (b.metacritic_score ?? -1) - (a.metacritic_score ?? -1) ||
            byTitle(a, b)
        );
        break;
      case 'release-desc':
      case 'release-asc': {
        const direction = filters.sort === 'release-desc' ? -1 : 1;
        list.sort((a, b) => {
          const aDate = a.release_date ?? '';
          const bDate = b.release_date ?? '';
          if (!aDate && !bDate) return byTitle(a, b);
          if (!aDate) return 1;
          if (!bDate) return -1;
          if (aDate === bDate) return byTitle(a, b);
          return aDate < bDate ? -direction : direction;
        });
        break;
      }
      case 'price-asc':
        list.sort((a, b) => priceOf(a) - priceOf(b) || byTitle(a, b));
        break;
      case 'price-desc':
        list.sort((a, b) => {
          const aPrice = priceOf(a);
          const bPrice = priceOf(b);
          if (aPrice === bPrice) return byTitle(a, b);
          if (!Number.isFinite(aPrice)) return 1;
          if (!Number.isFinite(bPrice)) return -1;
          return bPrice - aPrice;
        });
        break;
      default:
        // Relevance only reorders when the user has typed a query;
        // otherwise the curated catalog order is kept.
        if (q) list.sort((a, b) => relevance(b) - relevance(a) || byTitle(a, b));
    }

    return list;
  }, [games, filters]);

  const renderSidebar = (idPrefix: string) => (
    <div>
      <FilterGroup title="Genre">
        {genreList.map((gen) => (
          <CheckRow
            key={gen}
            label={gen}
            count={genreCounts.get(gen)}
            checked={filters.genres.includes(gen)}
            onChange={() => set({ genres: toggle(filters.genres, gen) })}
          />
        ))}
        {sortedGenres.length > GENRE_PREVIEW && (
          <button
            type="button"
            onClick={() => setShowAllGenres((open) => !open)}
            aria-expanded={showAllGenres}
            className="mt-1 flex min-h-9 items-center gap-1 text-xs font-semibold text-sky-400 transition-colors hover:text-sky-300"
          >
            {showAllGenres ? 'Show less' : `Show all ${sortedGenres.length}`}
            {showAllGenres ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </FilterGroup>

      <FilterGroup title="Platform">
        {platforms.map((p) => (
          <CheckRow
            key={p.id}
            label={p.name}
            count={platformCounts.get(p.id)}
            checked={filters.platforms.includes(p.id)}
            onChange={() => set({ platforms: toggle(filters.platforms, p.id) })}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Price" defaultOpen={false}>
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Free', free: true, max: null },
            { label: 'Under $15', free: false, max: 15 },
            { label: 'Under $30', free: false, max: 30 },
            { label: 'Under $50', free: false, max: 50 },
            { label: 'Any price', free: false, max: null },
          ].map((opt) => {
            const active = filters.freeOnly
              ? opt.free
              : !opt.free &&
                filters.maxPrice === opt.max &&
                !filters.freeOnly;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() =>
                  set({
                    freeOnly: opt.free,
                    maxPrice: opt.free ? null : opt.max,
                  })
                }
                aria-pressed={active}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                    : 'border-white/10 text-gray-400 hover:border-white/25 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="pt-2">
          <label
            htmlFor={`${idPrefix}-price-max`}
            className="flex items-center justify-between text-xs text-gray-400"
          >
            <span>Maximum price</span>
            <span className="font-semibold text-white">
              {filters.maxPrice === null ? 'Any' : `$${filters.maxPrice}`}
            </span>
          </label>
          <input
            id={`${idPrefix}-price-max`}
            type="range"
            min={0}
            max={MAX_PRICE}
            step={5}
            value={filters.maxPrice ?? MAX_PRICE}
            aria-valuetext={
              filters.maxPrice === null ? 'Any price' : `$${filters.maxPrice}`
            }
            onChange={(e) =>
              set({
                maxPrice: Number(e.target.value) >= MAX_PRICE ? null : Number(e.target.value),
                freeOnly: false,
              })
            }
            className="mt-2 w-full accent-sky-500"
          />
        </div>
      </FilterGroup>

      <FilterGroup title="Specials">
        <CheckRow
          label="On sale"
          checked={filters.onSaleOnly}
          onChange={() => set({ onSaleOnly: !filters.onSaleOnly })}
        />
        <CheckRow
          label="Free to play"
          checked={filters.freeOnly}
          onChange={() => set({ freeOnly: !filters.freeOnly })}
        />
      </FilterGroup>

      <FilterGroup title="Tags" defaultOpen={false}>
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => set({ tags: toggle(filters.tags, tag) })}
              aria-pressed={filters.tags.includes(tag)}
              className={`rounded-full border px-2.5 py-1.5 text-xs transition-colors ${
                filters.tags.includes(tag)
                  ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                  : 'border-white/10 text-gray-400 hover:border-white/25 hover:text-white'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </FilterGroup>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div
        ref={toolbarRef}
        className="sticky top-16 z-30 -mx-4 mb-5 border-b border-white/10 bg-ink-850/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
              Browse
            </h1>
            <p className="text-sm text-gray-400">
              {filtered.length} game{filtered.length !== 1 ? 's' : ''} found
              {filtered.length > visibleCount
                ? ` · showing ${visibleCount}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((o) => !o)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="mobile-filters"
              aria-haspopup="dialog"
              className="flex items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-sm font-semibold text-gray-300 hover:text-white lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-sky-400 px-1.5 text-xs font-bold text-slate-950">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <select
              aria-label="Sort games"
              value={filters.sort}
              onChange={(e) => set({ sort: e.target.value as SortKey })}
              className="rounded-md border border-white/10 bg-ink-700 px-3 py-2 text-sm text-gray-300 focus:border-sky-400 focus:outline-none"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  Sort: {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeFilterCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {filters.search.trim() && (
              <Chip
                label={`"${filters.search.trim()}"`}
                onRemove={() => set({ search: '' })}
              />
            )}
            {filters.genres.map((gen) => (
              <Chip
                key={gen}
                label={gen}
                onRemove={() => set({ genres: toggle(filters.genres, gen) })}
              />
            ))}
            {filters.tags.map((tag) => (
              <Chip
                key={tag}
                label={tag}
                onRemove={() => set({ tags: toggle(filters.tags, tag) })}
              />
            ))}
            {filters.platforms.map((pid) => (
              <Chip
                key={pid}
                label={
                  platforms.find((p) => p.id === pid)?.name ?? 'Platform'
                }
                onRemove={() =>
                  set({ platforms: toggle(filters.platforms, pid) })
                }
              />
            ))}
            {filters.maxPrice !== null && (
              <Chip
                label={`Under $${filters.maxPrice}`}
                onRemove={() => set({ maxPrice: null })}
              />
            )}
            {filters.onSaleOnly && (
              <Chip
                label="On sale"
                onRemove={() => set({ onSaleOnly: false })}
              />
            )}
            {filters.freeOnly && (
              <Chip
                label="Free to play"
                onRemove={() => set({ freeOnly: false })}
              />
            )}
            <button
              type="button"
              onClick={() => onFiltersChange(DEFAULT_FILTERS)}
              className="rounded-full border border-white/10 px-2.5 py-1 text-xs font-semibold text-gray-400 transition-colors hover:text-white"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-6">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div
            style={{ top: railTop, maxHeight: `calc(100vh - ${railTop + 16}px)` }}
            className="sticky overflow-y-auto rounded-xl border border-white/10 bg-ink-800 p-4"
          >
            {renderSidebar('desktop')}
          </div>
        </aside>

        {mobileFiltersOpen && (
          <aside
            ref={filterPanelRef}
            id="mobile-filters"
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            tabIndex={-1}
            className="fixed inset-x-0 bottom-0 top-16 z-40 flex flex-col bg-[#121216] lg:hidden"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Filters
              </h2>
              <button
                ref={filterCloseRef}
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
                aria-label="Close filters"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              {renderSidebar('mobile')}
            </div>
            <div className="border-t border-white/10 bg-[#121216] p-4">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-full rounded-md bg-sky-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
              >
                Show {filtered.length} game{filtered.length !== 1 ? 's' : ''}
              </button>
            </div>
          </aside>
        )}

        <div className="min-w-0 flex-1">
          <h2 className="sr-only">Game results</h2>
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-white/5 bg-[#1a1a22] p-12 text-center">
              <p className="text-lg font-semibold text-white">No games found</p>
              <p className="mt-1 text-sm text-gray-400">
                Try removing some filters or broadening your search.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {filtered.slice(0, visibleCount).map((g, index) => (
                  <GameCard
                    key={g.slug}
                    game={g}
                    onOpen={onOpenGame}
                    priority={index < 4}
                  />
                ))}
              </div>
              {visibleCount < filtered.length && (
                <div className="mt-8 flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((count) => count + PAGE_SIZE)
                    }
                    className="rounded-full border border-white/10 bg-white/5 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-sky-300"
                  >
                    Load more games
                  </button>
                  <p className="text-xs text-gray-400">
                    Showing {Math.min(visibleCount, filtered.length)} of{' '}
                    {filtered.length}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
