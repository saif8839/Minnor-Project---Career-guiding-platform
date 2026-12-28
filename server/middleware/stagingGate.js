const { timingSafeEqual } = require('node:crypto');
const { ConfigurationError } = require('../config/runtime');
const { databaseTarget } = require('../config/database');

function installStagingGate(app, env) {
  // Render supplies these markers independently of application configuration.
  // An absent secret (or an absent branch marker on Render) must not open staging.
  const renderStaging = env.RENDER_GIT_BRANCH === 'pathfinder-v2' ||
    (env.RENDER === 'true' && env.RENDER_GIT_BRANCH !== 'main');
  if (!renderStaging && env.STAGING_PROXY_SECRET === undefined) return;
  if (!/^[0-9a-f]{64}$/.test(env.STAGING_PROXY_SECRET ?? '')) {
    throw new ConfigurationError('A 32-byte hex STAGING_PROXY_SECRET is required for staging.');
  }
  if (renderStaging && (env.NODE_ENV !== 'production' ||
      databaseTarget(env.MONGO_URI).split('/').slice(1).join('/') !== 'careerpath_staging')) {
    throw new ConfigurationError('Render staging requires production mode and the careerpath_staging database.');
  }

  const expected = Buffer.from(env.STAGING_PROXY_SECRET, 'ascii');
  app.use((req, res, next) => {
    const credential = req.get('x-staging-proxy');
    delete req.headers['x-staging-proxy'];
    if (req.method === 'GET' && req.originalUrl === '/api/health') return next();
    if (/^[0-9a-f]{64}$/.test(credential ?? '') &&
        timingSafeEqual(expected, Buffer.from(credential, 'ascii'))) return next();

    res.set('Cache-Control', 'private, no-store');
    return res.status(403).json({ error: 'Staging access denied.', code: 'STAGING_DENIED' });
  });
}

module.exports = { installStagingGate };
