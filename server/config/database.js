const { ConfigurationError } = require('./runtime');

function databaseTarget(uri) {
  if (typeof uri !== 'string') throw new ConfigurationError('A MongoDB URI is required.');
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/(?:[^/@]+@)?([^/]+)\/([^?]+)(?:\?.*)?$/);
  if (!match) throw new ConfigurationError('Configure a MongoDB URI with an explicit database name.');
  return `${match[1].toLowerCase()}/${decodeURIComponent(match[2])}`;
}

function getDatabaseUri(env = process.env, { testUri } = {}) {
  const mode = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new ConfigurationError('NODE_ENV must be development, test, or production.');
  }
  if (mode === 'production') {
    if (!env.MONGO_URI) throw new ConfigurationError('MONGO_URI is required in production.');
    databaseTarget(env.MONGO_URI);
    return env.MONGO_URI;
  }
  if (mode === 'test') {
    if (!testUri || !/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(testUri)) {
      throw new ConfigurationError('Tests require a temporary loopback MongoDB URI supplied by the test harness.');
    }
    databaseTarget(testUri);
    return testUri;
  }
  if (!env.DEV_MONGO_URI) {
    throw new ConfigurationError('DEV_MONGO_URI is required for development. Existing MONGO_URI is never used as a development fallback.');
  }
  const target = databaseTarget(env.DEV_MONGO_URI);
  if (env.MONGO_URI && target === databaseTarget(env.MONGO_URI)) {
    throw new ConfigurationError('Development and production must use different databases.');
  }
  return env.DEV_MONGO_URI;
}

module.exports = { getDatabaseUri, databaseTarget };
