import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App, { type AppInitialData } from './App.tsx';
import { legacyHashPath } from './lib/routes';
import './index.css';

function readInitialData(): AppInitialData | null {
  const element = document.getElementById('gamepedia-data');
  if (!element?.textContent) return null;
  try {
    return JSON.parse(element.textContent) as AppInitialData;
  } catch {
    return null;
  }
}

const container = document.getElementById('root')!;

// Rewrite legacy `#/game/slug` links before picking the route, matching the
// behaviour of App when it runs without a prerendered path.
const legacy = legacyHashPath(window.location.hash);
if (legacy) window.history.replaceState({}, '', legacy);
const path = window.location.pathname;

const initialData = readInitialData();
const app = (
  <StrictMode>
    <App initialPath={path} initialData={initialData} />
  </StrictMode>
);

// Hydrate only when this exact path was prerendered. Unknown URLs are served
// 404.html, and a client-rendered fallback keeps their route correct.
if (initialData && container.dataset.ssrPath === path) {
  // Two frames let the prerendered HTML paint before React's hydration pass
  // competes for the main thread. Links work natively until then.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => hydrateRoot(container, app));
  });
} else {
  createRoot(container).render(app);
}
