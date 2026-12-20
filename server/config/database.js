function databaseTarget(uri) {
  if (typeof uri !== 'string') throw new Error('A MongoDB URI is required.');
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/(?:[^/@]+@)?([^/]+)\/([^?]+)(?:\?.*)?$/);
  if (!match) throw new Error('Configure a MongoDB URI with an explicit database name.');
  return `${match[1].toLowerCase()}/${decodeURIComponent(match[2])}`;
}

function getDatabaseUri(env = process.env, { testUri } = {}) {
  const mode = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  if (mode === 'production') {
    if (!env.MONGO_URI) throw new Error('MONGO_URI is required in production.');
    return env.MONGO_URI;
  }
  if (mode === 'test') {
    if (!testUri || !/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(testUri)) {
      throw new Error('Tests require a temporary loopback MongoDB URI supplied by the test harness.');
    }
    databaseTarget(testUri);
    return testUri;
  }
  if (!env.DEV_MONGO_URI) {
    throw new Error('DEV_MONGO_URI is required for development. Existing MONGO_URI is never used as a development fallback.');
  }
  const target = databaseTarget(env.DEV_MONGO_URI);
  if (env.MONGO_URI && target === databaseTarget(env.MONGO_URI)) {
    throw new Error('Development and production must use different databases.');
  }
  return env.DEV_MONGO_URI;
}

module.exports = { getDatabaseUri, databaseTarget };
