import { renderToString } from 'react-dom/server';
import App, { type AppInitialData } from './App.tsx';
import catalogData from '@/data/catalog.json';
import { toGameSummary } from './lib/games';
import type { GameSummary, Platform } from './lib/types';

interface CatalogSnapshot {
  generated_at: string;
  prices_updated_at?: string;
  games: GameSummary[];
  platforms: Platform[];
}

const snapshot = catalogData as unknown as CatalogSnapshot;

/**
 * The build embeds this snapshot so the prerendered markup and the browser's
 * hydration render use identical data. The app revalidates against D1 on
 * mount; the snapshot is the checked-in fallback/seed, not a second source of
 * truth.
 */
export const initialData: AppInitialData = {
  generated_at: snapshot.generated_at,
  prices_updated_at: snapshot.prices_updated_at,
  // Match /api/catalog's case-insensitive title order so swapping in the D1
  // response after hydration cannot reorder the grid.
  games: snapshot.games
    .map(toGameSummary)
    .sort((a, b) => a.title.localeCompare(b.title, 'en-US')),
  platforms: snapshot.platforms,
};

export function render(path: string): string {
  return renderToString(<App initialPath={path} initialData={initialData} />);
}
