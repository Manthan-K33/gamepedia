export type Route =
  | { name: 'home' }
  | { name: 'browse' }
  | { name: 'game'; slug: string }
  | { name: 'wishlist' }
  | { name: 'notfound' };

const GAME_PREFIX = '/game/';

/**
 * Parses a clean URL pathname into an app route. Query strings and hashes are
 * ignored so callers can pass `window.location.pathname` directly.
 */
export function parseRoute(pathname: string): Route {
  let path = pathname.split('?')[0].split('#')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);

  if (path === '/' || path === '') return { name: 'home' };
  if (path === '/browse') return { name: 'browse' };
  if (path === '/wishlist') return { name: 'wishlist' };

  if (path.startsWith(GAME_PREFIX)) {
    const raw = path.slice(GAME_PREFIX.length);
    if (!raw || raw.includes('/')) return { name: 'notfound' };
    try {
      const slug = decodeURIComponent(raw);
      return slug.includes('/') ? { name: 'notfound' } : { name: 'game', slug };
    } catch {
      return { name: 'notfound' };
    }
  }

  return { name: 'notfound' };
}

export function gamePath(slug: string): string {
  return `${GAME_PREFIX}${encodeURIComponent(slug)}`;
}

/**
 * Canonical game URL. In-app links, SEO tags and the sitemap all use the clean
 * no-slash form that Cloudflare Pages resolves to the flat prerendered file.
 */
export function gameCanonicalPath(slug: string): string {
  return gamePath(slug);
}

/**
 * Maps a legacy hash URL (`#/game/slug`) to its clean equivalent. Returns null
 * for hashes that are not app routes, such as in-page anchors.
 */
export function legacyHashPath(hash: string): string | null {
  if (!hash.startsWith('#/')) return null;
  const path = hash.slice(1);
  return path === '' ? '/' : path;
}
