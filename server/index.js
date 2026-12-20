const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const { getDatabaseUri } = require('./config/database');

dotenv.config();

const authRoutes = require('./routes/auth');
const nodeRoutes = require('./routes/nodes');
const searchRoutes = require('./routes/search');
const expertRoutes = require('./routes/experts');
const summaryRoutes = require('./routes/summary');

const app = express();

const allowedOrigins = ['http://localhost:5173', process.env.CLIENT_URL];
app.use(cors({ 
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  }, 
  credentials: true 
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/nodes', nodeRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/experts', expertRoutes);
app.use('/api/summary', summaryRoutes);

app.get('/', (req, res) => res.json({ message: 'PathFinder API running' }));

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await mongoose.connect(getDatabaseUri(), { serverSelectionTimeoutMS: 10000 });
    console.log('✅ MongoDB connected');
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('❌ Startup failed. Check database configuration and connectivity; credentials are not logged.');
    process.exitCode = 1;
  }
};

startServer();
