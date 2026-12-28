import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import handler from '../api/staging-proxy.mjs';
import routes from '../vercel.json' with { type: 'json' };

// Each Node test file runs in its own process. Never use provider credentials.
const settings = {
  STAGING_PROXY_SECRET: randomBytes(32).toString('hex'),
  STAGING_BACKEND_ORIGIN: 'https://isolated-stage.onrender.com',
  VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'pathfinder-v2',
};
const preview = 'https://preview.example.test';

test('proxy refuses incomplete settings, production, other branches and non-staging origins', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('unexpected network'); });
  for (const override of [
    { STAGING_PROXY_SECRET: '' }, { STAGING_BACKEND_ORIGIN: '' }, { VERCEL_ENV: 'production' },
    { VERCEL_GIT_COMMIT_REF: 'main' }, { STAGING_BACKEND_ORIGIN: 'https://example.test' },
    { STAGING_BACKEND_ORIGIN: 'https://minnor-project-career-guiding-platform.onrender.com' },
    { STAGING_BACKEND_ORIGIN: 'https://stage.onrender.com@other.example' },
  ]) {
    Object.assign(process.env, settings, override);
    const result = await handler.fetch(new Request(preview + '/api/ready'));
    assert.equal(result.status, 503);
    assert.match(result.headers.get('cache-control'), /no-store/);
  }
  assert.equal(network.mock.callCount(), 0);
});

test('fixed upstream gets only app credentials; browser gets app cookies/capabilities and no gate', async t => {
  Object.assign(process.env, settings);
  const appHeaders = {
    authorization: 'Bearer synthetic', origin: preview, referer: preview + '/tree',
    'x-csrf': '1', 'x-report-token': 'synthetic-report', 'x-node-access': 'synthetic-node',
    'content-type': 'application/json',
  };
  const cookie = 'pf_refresh=rotated; Path=/api/auth; Secure; HttpOnly; SameSite=Lax';
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, settings.STAGING_BACKEND_ORIGIN + '/api/auth/refresh');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'POST');
    assert.equal(await new Response(options.body).text(), '{}');
    for (const [key, value] of Object.entries(appHeaders)) assert.equal(options.headers.get(key), value);
    assert.equal(options.headers.get('cookie'), 'pf_refresh=synthetic');
    assert.ok(options.headers.get('x-staging-proxy') === settings.STAGING_PROXY_SECRET);
    assert.equal(options.headers.has('x-forwarded-for'), false);
    assert.equal(options.headers.has('x-vercel-protection-bypass'), false);
    return Response.json({ ok: true }, { headers: {
      'set-cookie': cookie, 'x-staging-proxy': settings.STAGING_PROXY_SECRET,
      'x-node-access': 'scoped', 'retry-after': '10', 'cache-control': 'public',
    } });
  });
  const [, apiRoute, spaRoute] = routes.routes;
  const path = '/api/auth/refresh';
  assert.match(path, new RegExp(apiRoute.src));
  assert.equal(spaRoute.dest, '/index.html');
  const destination = path.replace(new RegExp(apiRoute.src), apiRoute.dest);
  for (const route of ['/api/auth/refresh', destination]) {
    const result = await handler.fetch(new Request(preview + route, {
      method: 'POST', body: '{}', headers: {
        ...appHeaders, cookie: '_vercel_jwt=private; pf_refresh=synthetic',
        'X-Staging-Proxy': 'untrusted', 'x-forwarded-for': '192.0.2.1', 'x-vercel-protection-bypass': 'private',
      },
    }));
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { ok: true });
    assert.deepEqual(result.headers.getSetCookie(), [cookie]);
    assert.equal(result.headers.get('x-node-access'), 'scoped');
    assert.equal(result.headers.get('retry-after'), '10');
    assert.equal(result.headers.has('x-staging-proxy'), false);
    assert.match(result.headers.get('cache-control'), /no-store/);
  }
  assert.equal(network.mock.callCount(), 2);
});

test('rewrite preserves application queries and returns generic transport errors', async t => {
  Object.assign(process.env, settings);
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('internal transport error');
  });
  const result = await handler.fetch(new Request(preview + '/api/staging-proxy?__apiPath=explore&category=education&page=2'));
  assert.equal(result.status, 502);
  assert.equal(network.mock.calls[0].arguments[0], settings.STAGING_BACKEND_ORIGIN + '/api/explore?category=education&page=2');
  assert.deepEqual(await result.json(), { error: 'Staging API unavailable.' });
  const invalid = await handler.fetch(new Request(preview + '/api/staging-proxy?__apiPath=..%2Fother'));
  assert.equal(invalid.status, 400);
  assert.equal(network.mock.callCount(), 1);
});
