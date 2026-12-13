import { getStore } from '@netlify/blobs';
import { handle } from '../lib/core.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  let body = {};
  if (req.method === 'POST') {
    try { body = await req.json(); } catch { body = {}; }
  }
  const store = getStore({ name: 'ereje-rooms', consistency: 'strong' });
  try {
    const { status, body: out } = await handle(store, req.method, path, Object.fromEntries(url.searchParams), body);
    return new Response(JSON.stringify(out), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: 'Сервер қатесі' }), { status: 500, headers: { 'content-type': 'application/json' } });
  }
};

export const config = { path: '/api/*' };
