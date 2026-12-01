// GET /api/game/<slug> — the full wiki entry for a single game.
// The list endpoint only returns card fields; this is fetched when a game page
// opens, which keeps the homepage payload small.

import {
  respondGame,
  type Env,
} from '../catalog';

interface Context {
  request: Request;
  env: Env;
  params: { slug: string | string[] };
}

function slugFrom(params: Context['params']): string {
  const raw = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  try {
    return decodeURIComponent(raw ?? '');
  } catch {
    return '';
  }
}

export async function onRequestGet({
  request,
  env,
  params,
}: Context): Promise<Response> {
  const slug = slugFrom(params);
  if (!slug) {
    return new Response(JSON.stringify({ error: 'Game not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
  return respondGame(request, env, slug);
}

export async function onRequestHead(context: Context): Promise<Response> {
  const response = await onRequestGet(context);
  return new Response(null, {
    status: response.status,
    headers: response.headers,
  });
}
