const KNOWN_EXAMPLE_SECRETS = new Set([
  '<local-development-secret>',
  'changeme',
  'change-me',
  'dev-secret',
  'development-secret',
  'jwt-secret',
  'password',
  'secret',
  'supersecret',
  'test-secret',
  'your-secret-key',
  'your_jwt_secret',
  'phase-1a-test-secret',
  'isolated-phase-1b-secret',
  'isolated-phase-1c-secret',
]);

class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

function validateClientOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigurationError('CLIENT_URL must be a valid http(s) origin.');
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
    url.pathname !== '/' || url.search || url.hash) {
    throw new ConfigurationError('CLIENT_URL must be an http(s) origin without credentials, path, query or hash.');
  }
  return url.origin;
}

function validateJwtSecret(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ConfigurationError('JWT_SECRET is required.');
  }
  const secret = value.trim();
  if (KNOWN_EXAMPLE_SECRETS.has(secret.toLowerCase())) {
    throw new ConfigurationError('JWT_SECRET uses a known example value; generate a unique secret.');
  }
  if (secret.length < 32 || new Set(secret).size < 8) {
    throw new ConfigurationError('JWT_SECRET is too weak; use at least 32 characters with varied characters.');
  }
  return secret;
}

function validateRuntimeConfig(env = process.env) {
  const mode = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new ConfigurationError('NODE_ENV must be development, test, or production.');
  }
  validateJwtSecret(env.JWT_SECRET);
  if (mode === 'production' && !env.CLIENT_URL) {
    throw new ConfigurationError('CLIENT_URL is required in production.');
  }
  if (env.CLIENT_URL) validateClientOrigin(env.CLIENT_URL);
  return { mode };
}

module.exports = {
  KNOWN_EXAMPLE_SECRETS,
  ConfigurationError,
  validateClientOrigin,
  validateJwtSecret,
  validateRuntimeConfig,
};
