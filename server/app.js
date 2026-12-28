const express = require('express');
const { randomUUID } = require('node:crypto');
const { isIP } = require('node:net');
const helmet = require('helmet');
const cors = require('cors');
const { createLimit } = require('./middleware/rateLimits');
const { installStagingGate } = require('./middleware/stagingGate');
const { ValidationError } = require('./utils/validation');
const { createGenerationCache } = require('./utils/generationCache');
const { AIRequestError } = require('./utils/aiRequest');
const { quotaConfig } = require('./services/aiQuota');
const { checkReadiness } = require('./services/readiness');

function sanitizeRoutePath(req) {
  // Never log raw query strings (can contain search PII) or request bodies.
  // Redact dynamic path segments (ObjectIds, UUIDs, numeric IDs, tokens) to avoid
  // leaking identifiers/capability-like values into logs.
  const raw = (req.baseUrl || '') + (req.route?.path || req.path || '/');
  const path = typeof raw === 'string' ? raw : '/';
  const redacted = path
    .split('/')
    .map((seg) => {
      if (!seg) return seg;
      if (/^[a-f0-9]{24}$/i.test(seg)) return ':id'; // ObjectId
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ':uuid';
      if (/^d+$/.test(seg)) return ':n';
      if (seg.length > 32) return ':token';
      return /^[a-zA-Z0-9._-]+$/.test(seg) ? seg : ':seg';
    })
    .join('/');
  return redacted.slice(0, 120) || '/';
}

function requestLogger(req, res, next) {
  const started = process.hrtime.bigint();
  req.requestId = req.get('x-request-id') || randomUUID();
  res.set('X-Request-Id', req.requestId);
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const entry = {
      event: 'http_request',
      requestId: req.requestId,
      method: req.method,
      route: sanitizeRoutePath(req),
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    };
    console.log(JSON.stringify(entry));
  });
  next();
}

function createApp(env = process.env) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store, private');
    res.set('Pragma', 'no-cache');
    res.vary('Authorization, Cookie, X-Report-Token, X-Node-Access, Origin');
    next();
  });
  installStagingGate(app, env);
  app.use(requestLogger);
  if (env.TRUSTED_PROXY_IPS) {
    const ips = env.TRUSTED_PROXY_IPS.split(',').map(ip => ip.trim());
    if (!ips.every(ip => isIP(ip))) throw new Error('Expected explicit IP addresses in TRUSTED_PROXY_IPS.');
    app.set('trust proxy', ips);
  }
  const origins = new Set();
  if (env.NODE_ENV !== 'production') origins.add('http://localhost:5173');
  if (env.CLIENT_URL) {
    const url = new URL(env.CLIENT_URL);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) throw new Error('Expected an origin in CLIENT_URL.');
    origins.add(url.origin);
  }

  app.use(helmet({
    contentSecurityPolicy: { directives: { frameSrc: ["'self'", 'https://www.youtube.com'] } },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use((req, res, next) => {
    if (req.headers.origin !== undefined && !origins.has(req.headers.origin)) {
      return res.status(403).json({ error: 'Origin is not allowed.', code: 'ORIGIN_DENIED' });
    }
    next();
  });
  app.use(cors({
    origin: [...origins], credentials: true, methods: ['GET', 'HEAD', 'POST', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-CSRF', 'X-Report-Token', 'X-Node-Access'],
    exposedHeaders: ['Retry-After', 'RateLimit', 'RateLimit-Policy', 'X-Can-Generate', 'X-Node-Access'],
  }));
  app.locals.allowedOrigins = [...origins];
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true, status: 'ok' });
  });
  app.get('/api/ready', async (_req, res) => {
    try {
      const production = env.NODE_ENV === 'production';
      const readiness = await checkReadiness({ production });
      if (readiness.ok) return res.status(200).json({ ok: true, status: 'ready' });
      return res.status(503).json({ ok: false, status: 'not_ready' });
    } catch {
      return res.status(503).json({ ok: false, status: 'not_ready' });
    }
  });
  app.use('/api', createLimit('API', env.API_RATE_LIMIT, 180, 1));
  app.use('/api/auth', createLimit('authentication', env.AUTH_RATE_LIMIT, 40, 15));
  app.locals.aiLimiter = createLimit('AI', env.AI_RATE_LIMIT, 10, 1);
  app.locals.aiQuota = quotaConfig(env);
  app.locals.generate = createGenerationCache();
  app.locals.nodeGenerationReady = env.NODE_ENV !== 'production';
  app.use('/api', express.json({ limit: '16kb' }));
  app.use('/api', (req, res, next) => {
    const search = /^\/search\/?$/i.test(req.path);
    const explore = /^\/explore\/?$/i.test(req.path);
    const allowed = search ? ['q'] : explore ? ['category', 'interest', 'page', 'limit'] : [];
    if (Object.keys(req.query).some(key => !allowed.includes(key))) {
      throw new ValidationError('Unexpected query parameter.');
    }
    const acceptsBody = req.method === 'POST' || req.method === 'DELETE';
    if (acceptsBody && req.headers['content-length'] !== '0' && req.is('application/json') === false) {
      return res.status(415).json({ error: 'Use application/json.', code: 'UNSUPPORTED_MEDIA_TYPE' });
    }
    if (req.body !== undefined && (Array.isArray(req.body) || !acceptsBody ||
      typeof req.body !== 'object' || req.body === null)) {
      throw new ValidationError('Expected a JSON object body.');
    }
    next();
  });
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/nodes', require('./routes/nodes'));
  app.use('/api/skills', require('./routes/skills'));
  app.use('/api/explore', require('./routes/explore'));
  app.use('/api/search', require('./routes/search'));
  app.use('/api/experts', require('./routes/experts'));
  app.use('/api/summary', require('./routes/summary'));
  app.get('/', (req, res) => res.json({ message: 'PathFinder API running' }));
  app.use((req, res) => res.status(404).json({ error: 'Route not found.', code: 'NOT_FOUND' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message, code: err.code });
    if (err instanceof AIRequestError) {
      if (err.code === 'AI_QUOTA_EXCEEDED' && Number.isFinite(err.retryAfterSeconds)) {
        res.set('Retry-After', String(Math.max(1, Math.ceil(err.retryAfterSeconds))));
      }
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    // Parser and routing errors can include raw input. Never serialize them.
    const errors = {
      400: ['Malformed request.', 'BAD_REQUEST'],
      413: ['Request body is too large.', 'BODY_TOO_LARGE'],
      415: ['Unsupported request encoding.', 'UNSUPPORTED_MEDIA_TYPE'],
    };
    const status = Object.hasOwn(errors, err.status) ? err.status : 500;
    const [error, code] = errors[status] || ['Internal server error.', 'INTERNAL_ERROR'];
    if (status >= 500) {
      console.error(JSON.stringify({
        event: 'server_error',
        requestId: req.requestId || null,
        method: req.method,
        route: sanitizeRoutePath(req),
        status,
        code,
      }));
    }
    res.status(status).json({ error, code });
  });
  return app;
}

module.exports = { createApp };
