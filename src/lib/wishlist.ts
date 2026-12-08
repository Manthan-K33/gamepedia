import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'gamepedia:wishlist';
const LEGACY_PREFIX = 'wishlist-';
const CHANGE_EVENT = 'gamepedia:wishlist-change';

let syncEnabled = false;

/** Called by the auth client after it knows whether a session exists. */
export function setWishlistSyncEnabled(enabled: boolean): void {
  syncEnabled = enabled;
}

function readStorage(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const slugs = Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === 'string')
      : [];

    // Migrate the original one-key-per-game format on first read.
    const migrated = new Set(slugs);
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith(LEGACY_PREFIX)) continue;
      const slug = key.slice(LEGACY_PREFIX.length);
      try {
        if (JSON.parse(window.localStorage.getItem(key) ?? 'false') === true) {
          migrated.add(slug);
        }
      } catch {
        // Ignore malformed legacy values.
      }
      window.localStorage.removeItem(key);
      i -= 1;
    }

    const next = [...migrated];
    if (next.length !== slugs.length) writeStorage(next, false);
    return next;
  } catch {
    return [];
  }
}

function writeStorage(slugs: string[], notify = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slugs));
  } catch {
    // Storage can be unavailable (private mode); callers keep in-memory state.
  }
  if (notify) window.dispatchEvent(new Event(CHANGE_EVENT));
}

function notifyServer(slug: string, action: 'add' | 'remove'): void {
  if (!syncEnabled || typeof window === 'undefined') return;
  void fetch('/api/wishlist', {
    method: action === 'add' ? 'POST' : 'DELETE',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ slug }),
  }).catch(() => {
    // The local wishlist stays authoritative if sync is unavailable.
  });
}

export function readWishlist(): string[] {
  return readStorage();
}

export function writeWishlist(slugs: string[]): string[] {
  const unique = [...new Set(slugs)];
  writeStorage(unique);
  return unique;
}

export function toggleWishlist(slug: string): string[] {
  const current = readStorage();
  const exists = current.includes(slug);
  const next = exists
    ? current.filter((item) => item !== slug)
    : [...current, slug];
  writeStorage(next);
  notifyServer(slug, exists ? 'remove' : 'add');
  return next;
}

export function removeFromWishlist(slug: string): string[] {
  const next = readStorage().filter((item) => item !== slug);
  writeStorage(next);
  notifyServer(slug, 'remove');
  return next;
}

/** Merge server data after login without losing games saved while signed out. */
export function mergeWishlist(slugs: string[]): string[] {
  const next = [...new Set([...readStorage(), ...slugs])];
  writeStorage(next);
  return next;
}

export function clearWishlist(): string[] {
  writeStorage([]);
  return [];
}

export function useWishlist() {
  // Server-render an empty list so the prerendered markup and the hydration
  // render agree; the effect then loads this device's saved games.
  const [slugs, setSlugs] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setSlugs(readWishlist());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(CHANGE_EVENT, sync);
    };
  }, []);

  const has = useCallback((slug: string) => slugs.includes(slug), [slugs]);

  const toggle = useCallback((slug: string) => {
    const next = toggleWishlist(slug);
    setSlugs(next);
    return next.includes(slug);
  }, []);

  const remove = useCallback((slug: string) => {
    setSlugs(removeFromWishlist(slug));
  }, []);

  return { slugs, count: slugs.length, has, toggle, remove };
}
