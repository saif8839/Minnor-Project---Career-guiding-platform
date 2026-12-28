// Vercel Node function, outside the Vite browser entry points.
import { env } from 'node:process';

const requestHeaders = ['authorization', 'content-type', 'origin', 'referer', 'x-csrf',
  'x-report-token', 'x-node-access', 'access-control-request-method', 'access-control-request-headers'];
const responseHeaders = ['content-type', 'vary', 'retry-after', 'ratelimit', 'ratelimit-policy',
  'x-request-id', 'x-can-generate', 'x-node-access', 'access-control-allow-origin',
  'access-control-allow-credentials', 'access-control-allow-methods', 'access-control-allow-headers',
  'access-control-expose-headers', 'x-content-type-options', 'content-security-policy',
  'referrer-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy',
  'x-frame-options', 'strict-transport-security'];
const noStore = { 'cache-control': 'private, no-store', pragma: 'no-cache' };

function unavailable(status) {
  return Response.json({ error: 'Staging API unavailable.' }, { status, headers: noStore });
}

export default {
  async fetch(request) {
    const origin = env.STAGING_BACKEND_ORIGIN;
    const secret = env.STAGING_PROXY_SECRET;
    if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== 'pathfinder-v2' ||
        !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin ?? '') ||
        origin === 'https://minnor-project-career-guiding-platform.onrender.com' ||
        !/^[0-9a-f]{64}$/.test(secret ?? '')) return unavailable(503);

    const url = new URL(request.url);
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) return unavailable(404);
    // Vercel can present the internal rewrite destination. Resolve its captured
    // API path as path segments only, never as an absolute or relative URL.
    if (url.pathname === '/api/staging-proxy') {
      const route = url.searchParams.get('__apiPath') ?? '';
      if (!/^(?:[\w-]+\/)*[\w-]*$/.test(route)) return unavailable(400);
      url.pathname = `/api/${route}`;
    }
    url.searchParams.delete('__apiPath');
    // Build fresh headers. Never forward a caller's gate, proxy/IP headers, Host,
    // Vercel login cookies or protection-bypass credentials to Render.
    const headers = new Headers();
    for (const name of requestHeaders) {
      if (request.headers.has(name)) headers.set(name, request.headers.get(name));
    }
    const refresh = request.headers.get('cookie')?.split(';').map(c => c.trim())
      .find(c => c.startsWith('pf_refresh='));
    if (refresh) headers.set('cookie', refresh);
    headers.set('x-staging-proxy', secret);

    try {
      const upstream = await fetch(origin + url.pathname + url.search, {
        method: request.method, headers, body: request.body, duplex: 'half',
        redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
      });
      const outgoing = new Headers(noStore);
      for (const name of responseHeaders) {
        if (upstream.headers.has(name)) outgoing.set(name, upstream.headers.get(name));
      }
      for (const cookie of upstream.headers.getSetCookie()) {
        if (cookie.startsWith('pf_refresh=')) outgoing.append('set-cookie', cookie);
      }
      return new Response(upstream.body, { status: upstream.status, headers: outgoing });
    } catch {
      // Transport errors can contain upstream details; do not return or log them.
      return unavailable(502);
    }
  },
};
