import { describe, expect, it } from 'vitest';
import {
  gameCanonicalPath,
  gamePath,
  legacyHashPath,
  parseRoute,
} from './routes';

describe('parseRoute', () => {
  it('maps the home path', () => {
    expect(parseRoute('/')).toEqual({ name: 'home' });
    expect(parseRoute('')).toEqual({ name: 'home' });
  });

  it('maps browse with an optional trailing slash', () => {
    expect(parseRoute('/browse')).toEqual({ name: 'browse' });
    expect(parseRoute('/browse/')).toEqual({ name: 'browse' });
  });

  it('maps the wishlist path', () => {
    expect(parseRoute('/wishlist')).toEqual({ name: 'wishlist' });
    expect(parseRoute('/wishlist/')).toEqual({ name: 'wishlist' });
  });

  it('maps a game slug', () => {
    expect(parseRoute('/game/hades')).toEqual({ name: 'game', slug: 'hades' });
    expect(parseRoute('/game/hades/')).toEqual({ name: 'game', slug: 'hades' });
  });

  it('decodes a URI-encoded slug', () => {
    expect(parseRoute('/game/baldur%27s-gate-3')).toEqual({
      name: 'game',
      slug: "baldur's-gate-3",
    });
  });

  it('rejects incomplete and nested game paths', () => {
    expect(parseRoute('/game/')).toEqual({ name: 'notfound' });
    expect(parseRoute('/game/foo/bar')).toEqual({ name: 'notfound' });
  });

  it('rejects malformed URI components', () => {
    expect(parseRoute('/game/%E0%A4%A')).toEqual({ name: 'notfound' });
  });

  it('rejects unknown paths', () => {
    expect(parseRoute('/unknown')).toEqual({ name: 'notfound' });
  });
});

describe('gamePath', () => {
  it('builds a clean URL', () => {
    expect(gamePath('the-witcher-3-wild-hunt')).toBe(
      '/game/the-witcher-3-wild-hunt'
    );
  });

  it('encodes unsafe characters', () => {
    expect(gamePath('a b')).toBe('/game/a%20b');
  });
});

describe('gameCanonicalPath', () => {
  it('matches the trailing-slash URL Cloudflare Pages serves', () => {
    expect(gameCanonicalPath('hades')).toBe('/game/hades');
  });
});

describe('legacyHashPath', () => {
  it('converts app hashes to clean paths', () => {
    expect(legacyHashPath('#/game/hades')).toBe('/game/hades');
    expect(legacyHashPath('#/browse')).toBe('/browse');
    expect(legacyHashPath('#/')).toBe('/');
  });

  it('ignores non-route hashes', () => {
    expect(legacyHashPath('')).toBeNull();
    expect(legacyHashPath('#section')).toBeNull();
  });
});
