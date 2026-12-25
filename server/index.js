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

const startServer = async () => {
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
    console.log('✅ MongoDB connected');
    app.listen(PORT, HOST, () => console.log(`🚀 Server running on http://${HOST}:${PORT}`));
  } catch (err) {
    // Configuration messages are written for operators and never include secret values.
    if (err instanceof ConfigurationError) console.error(`❌ Startup configuration error: ${err.message}`);
    else console.error('❌ Startup failed. Check server configuration and database connectivity.');
    process.exitCode = 1;
  }
};

startServer();
