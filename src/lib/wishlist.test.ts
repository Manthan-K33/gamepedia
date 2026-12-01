import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  mergeWishlist,
  readWishlist,
  removeFromWishlist,
  toggleWishlist,
  writeWishlist,
} from './wishlist';

function createStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

let store: ReturnType<typeof createStorage>;

beforeEach(() => {
  store = createStorage();
  vi.stubGlobal('window', {
    localStorage: store,
    dispatchEvent: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('wishlist', () => {
  it('starts empty', () => {
    expect(readWishlist()).toEqual([]);
  });

  it('toggles games in and out', () => {
    expect(toggleWishlist('hades')).toEqual(['hades']);
    expect(toggleWishlist('celeste')).toEqual(['hades', 'celeste']);
    expect(toggleWishlist('hades')).toEqual(['celeste']);
    expect(removeFromWishlist('celeste')).toEqual([]);
  });

  it('deduplicates writes and preserves order', () => {
    expect(writeWishlist(['b', 'a', 'b'])).toEqual(['b', 'a']);
    expect(readWishlist()).toEqual(['b', 'a']);
  });

  it('merges server entries without dropping local saves', () => {
    writeWishlist(['local']);
    expect(mergeWishlist(['server', 'local'])).toEqual(['local', 'server']);
  });

  it('migrates the old one-key-per-game format', () => {
    store.setItem('wishlist-hades', 'true');
    store.setItem('wishlist-celeste', 'false');
    store.setItem('wishlist-broken', '{');

    expect(readWishlist()).toEqual(['hades']);
    expect(store.getItem('wishlist-hades')).toBeNull();
    expect(store.getItem('wishlist-celeste')).toBeNull();
    expect(store.getItem('wishlist-broken')).toBeNull();
    expect(JSON.parse(store.getItem('gamepedia:wishlist') ?? '[]')).toEqual([
      'hades',
    ]);
  });

  it('survives storage failures', () => {
    vi.stubGlobal('window', {
      localStorage: {
        get length() {
          throw new Error('blocked');
        },
      },
      dispatchEvent: vi.fn(),
    });
    expect(readWishlist()).toEqual([]);
    expect(() => writeWishlist(['a'])).not.toThrow();
  });
});
