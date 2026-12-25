const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { getDatabaseUri } = require('./config/database');
const { ConfigurationError, validateRuntimeConfig } = require('./config/runtime');

dotenv.config();

const { createApp } = require('./app');
const { generationIndexReady } = require('./utils/generatedNodes');
const { supportsTransactions } = require('./services/accountLifecycle');

const PORT = process.env.PORT || 5000;
// Local development stays on loopback; a deployed process can bind explicitly.
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS || 10000);

function logEvent(event, fields = {}) {
  console.log(JSON.stringify({ event, ...fields }));
}

function logError(event, fields = {}) {
  console.error(JSON.stringify({ event, ...fields }));
}

async function closeMongo() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
}

const startServer = async () => {
  let server;
  let shuttingDown = false;

  const shutdown = async (signal, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logEvent('shutdown_started', { signal });
    const forceTimer = setTimeout(() => {
      logError('shutdown_forced', { signal, timeoutMs: SHUTDOWN_TIMEOUT_MS });
      try { server?.closeAllConnections?.(); } catch { /* ignore */ }
      process.exitCode = 1;
      if (typeof process.exit === 'function') process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref?.();

    try {
      if (server) {
        await new Promise((resolve) => {
          server.close(() => resolve());
          // Drain active requests, but don't let idle keep-alive sockets hang shutdown.
          if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
        });
      }
      await closeMongo();
      logEvent('shutdown_complete', { signal });
      clearTimeout(forceTimer);
      process.exitCode = exitCode;
      if (typeof process.exit === 'function') process.exit(exitCode);
    } catch {
      logError('shutdown_failed', { signal });
      clearTimeout(forceTimer);
      process.exitCode = 1;
      if (typeof process.exit === 'function') process.exit(1);
    }
  };

  if (typeof process.once === 'function') {
    process.once('SIGTERM', () => { void shutdown('SIGTERM', 0); });
    process.once('SIGINT', () => { void shutdown('SIGINT', 0); });
  }

  try {
    validateRuntimeConfig(process.env);
    const app = createApp();
    const production = process.env.NODE_ENV === 'production';
    await mongoose.connect(getDatabaseUri(), { serverSelectionTimeoutMS: 10000, autoIndex: !production, autoCreate: !production });
    if (production && !(await supportsTransactions())) {
      throw new ConfigurationError('MongoDB transactions are required in production for account lifecycle safety. Use a replica set or sharded cluster with transaction support.');
    }
    app.locals.nodeGenerationReady = await generationIndexReady(production);
    if (!app.locals.nodeGenerationReady) console.warn('Node generation disabled: generated-node index is missing.');
    logEvent('db_connected', { nodeEnv: process.env.NODE_ENV || 'development' });
    server = app.listen(PORT, HOST, () => {
      logEvent('server_started', { host: HOST, port: Number(PORT), nodeEnv: process.env.NODE_ENV || 'development' });
    });
    if (server && typeof server.on === 'function') {
      server.on('error', (err) => {
        logError('server_listen_failed', { code: err?.code || 'LISTEN_FAILED' });
        void shutdown('listen_error', 1);
      });
    }
  } catch (err) {
    // Configuration messages are written for operators and never include secret values.
    if (err instanceof ConfigurationError) console.error(`Startup configuration error: ${err.message}`);
    else logError('startup_failed');
    try {
      await closeMongo();
    } catch {
      // ignore cleanup error
    }
    process.exitCode = 1;
  }
};

startServer();
