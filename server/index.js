const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const authRoutes = require('./routes/auth');
const nodeRoutes = require('./routes/nodes');
const searchRoutes = require('./routes/search');
const expertRoutes = require('./routes/experts');
const summaryRoutes = require('./routes/summary');

const app = express();

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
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
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/pathfinder';

const startServer = async () => {
  try {
    let uri = MONGO_URI;
      const conn = await mongoose.connect(process.env.MONGO_URI);
      console.log('✅ Local MongoDB connected' , conn.connection.name);
      
      // Check if we need to seed
      const Node = require('./models/Node');
      const nodeCount = await Node.countDocuments();
      if (nodeCount === 0) {
        console.log('🌱 Database is empty, seeding...');
        const seed = require('./seed');
        await seed();
      }
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('❌ Failed to start server:', err);
  }
};

startServer();
