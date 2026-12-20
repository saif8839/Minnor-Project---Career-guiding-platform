const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { getDatabaseUri } = require('./config/database');

dotenv.config();

const { createApp } = require('./app');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    const app = createApp();
    await mongoose.connect(getDatabaseUri(), { serverSelectionTimeoutMS: 10000 });
    console.log('✅ MongoDB connected');
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('❌ Startup failed. Check server configuration and database connectivity.');
    process.exitCode = 1;
  }
};

startServer();
