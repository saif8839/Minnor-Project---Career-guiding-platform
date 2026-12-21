const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { getDatabaseUri } = require('./config/database');
const { ConfigurationError, validateRuntimeConfig } = require('./config/runtime');

dotenv.config();

const { createApp } = require('./app');
const { generationIndexReady } = require('./utils/generatedNodes');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    validateRuntimeConfig(process.env);
    const app = createApp();
    const production = process.env.NODE_ENV === 'production';
    await mongoose.connect(getDatabaseUri(), { serverSelectionTimeoutMS: 10000, autoIndex: !production, autoCreate: !production });
    app.locals.nodeGenerationReady = await generationIndexReady(production);
    if (!app.locals.nodeGenerationReady) console.warn('Node generation disabled: generated-node index is missing.');
    console.log('✅ MongoDB connected');
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  } catch (err) {
    // Configuration messages are written for operators and never include secret values.
    if (err instanceof ConfigurationError) console.error(`❌ Startup configuration error: ${err.message}`);
    else console.error('❌ Startup failed. Check server configuration and database connectivity.');
    process.exitCode = 1;
  }
};

startServer();
