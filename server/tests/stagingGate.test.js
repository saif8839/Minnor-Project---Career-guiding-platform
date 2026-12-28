const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { createApp } = require('../app');

const staging = {
  RENDER: 'true', RENDER_GIT_BRANCH: 'pathfinder-v2', NODE_ENV: 'production',
  MONGO_URI: 'mongodb://db.invalid/careerpath_staging', CLIENT_URL: 'https://preview.example.test',
};

test('Render staging fails before listening if its credential or isolated DB is missing', () => {
  assert.throws(() => createApp(staging), /STAGING_PROXY_SECRET/);
  assert.throws(() => createApp({ ...staging, RENDER_GIT_BRANCH: undefined }), /STAGING_PROXY_SECRET/);
  assert.throws(() => createApp({ ...staging, STAGING_PROXY_SECRET: 'weak' }), /STAGING_PROXY_SECRET/);
  assert.throws(() => createApp({
    ...staging, STAGING_PROXY_SECRET: randomBytes(32).toString('hex'), MONGO_URI: 'mongodb://db.invalid/other',
  }), /careerpath_staging/);
  assert.doesNotThrow(() => createApp({ ...staging, RENDER_GIT_BRANCH: 'main' }));
});

test('only exact GET health is public; authorized requests still encounter app controls', async t => {
  const secret = randomBytes(32).toString('hex');
  const server = createApp({ ...staging, STAGING_PROXY_SECRET: secret, API_RATE_LIMIT: '1' })
    .listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(origin + '/api/health')).status, 200);
  for (const [method, path] of [
    ['GET', '/'], ['GET', '/api/ready'], ['GET', '/api/explore'], ['POST', '/api/auth/register'],
    ['HEAD', '/api/health'], ['OPTIONS', '/api/ready'], ['GET', '/api/health/'],
  ]) {
    const result = await fetch(origin + path, { method });
    assert.equal(result.status, 403, `${method} ${path}`);
    assert.match(result.headers.get('cache-control'), /no-store/);
  }
  const denied = await fetch(origin + '/api/ready', { headers: {
    origin: staging.CLIENT_URL, 'x-staging-proxy': randomBytes(32).toString('hex'),
  } });
  assert.equal((await denied.json()).code, 'STAGING_DENIED');
  const headers = { 'x-staging-proxy': secret };
  const wrongOrigin = await fetch(origin + '/', { headers: { ...headers, origin: 'https://other.invalid' } });
  assert.equal((await wrongOrigin.json()).code, 'ORIGIN_DENIED');
  const appResponse = await fetch(origin + '/api/auth/refresh', {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}',
  });
  assert.equal(appResponse.status, 403);
  assert.match((await appResponse.json()).code, /CSRF/);
  const limited = await fetch(origin + '/api/nodes', { headers });
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('cache-control'), /no-store/);
  assert.equal(limited.headers.has('x-staging-proxy'), false);
});
