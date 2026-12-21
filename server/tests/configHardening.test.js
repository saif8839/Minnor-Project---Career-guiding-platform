const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getDatabaseUri } = require('../config/database');
const {
  ConfigurationError,
  validateClientOrigin,
  validateJwtSecret,
  validateRuntimeConfig,
} = require('../config/runtime');

const STRONG_SECRET = 'Pf8!qR2#vL9@xT4$mN7&cK1*wD6^hG3%';

test('production database configuration requires an explicit database name', () => {
  const production = 'mongodb+srv://user:secret@production.invalid/live?retryWrites=true';
  assert.equal(getDatabaseUri({ NODE_ENV: 'production', MONGO_URI: production }), production);
  for (const uri of [
    'mongodb+srv://user:secret@production.invalid',
    'mongodb+srv://user:secret@production.invalid/?retryWrites=true',
    'mongodb://127.0.0.1:27017/',
  ]) {
    assert.throws(() => getDatabaseUri({ NODE_ENV: 'production', MONGO_URI: uri }),
      error => error instanceof ConfigurationError && /database name/.test(error.message));
  }
  assert.throws(() => getDatabaseUri({ NODE_ENV: 'production' }), /MONGO_URI/);
});

test('JWT secrets reject missing, empty, weak and example values without echoing them', () => {
  for (const value of [undefined, null, '', '   ', 'short-secret', 'a'.repeat(40)]) {
    assert.throws(() => validateJwtSecret(value), ConfigurationError);
  }
  assert.throws(() => validateJwtSecret('<local-development-secret>'), /known example/);
  assert.throws(() => validateJwtSecret('changeme'), /known example/);
  const weak = 'abcdefg'.repeat(5);
  try {
    validateJwtSecret(weak);
    assert.fail('Expected a weak secret to be rejected');
  } catch (error) {
    assert.equal(error instanceof ConfigurationError, true);
    assert.equal(error.message.includes(weak), false);
  }
  assert.equal(validateJwtSecret(STRONG_SECRET), STRONG_SECRET);
});

test('CLIENT_URL must be an origin and is required in production', () => {
  assert.equal(validateClientOrigin('https://app.example.test'), 'https://app.example.test');
  assert.equal(validateClientOrigin('http://localhost:5173/'), 'http://localhost:5173');
  for (const value of ['not-a-url', 'ftp://app.example.test', 'https://user:pass@app.example.test',
    'https://app.example.test/path', 'https://app.example.test?query=1', 'https://app.example.test#hash']) {
    assert.throws(() => validateClientOrigin(value), ConfigurationError);
  }
  assert.throws(() => validateRuntimeConfig({ NODE_ENV: 'production', JWT_SECRET: STRONG_SECRET }), /CLIENT_URL/);
  const valid = { NODE_ENV: 'production', JWT_SECRET: STRONG_SECRET, CLIENT_URL: 'https://app.example.test' };
  assert.deepEqual(validateRuntimeConfig(valid), { mode: 'production' });
  assert.deepEqual(validateRuntimeConfig({ NODE_ENV: 'development', JWT_SECRET: STRONG_SECRET }), { mode: 'development' });
});

test('runtime configuration rejects invalid modes and secrets before startup', () => {
  assert.throws(() => validateRuntimeConfig({ NODE_ENV: 'staging', JWT_SECRET: STRONG_SECRET }), /NODE_ENV/);
  assert.throws(() => validateRuntimeConfig({ NODE_ENV: 'production', CLIENT_URL: 'https://app.example.test' }), /JWT_SECRET/);
});
