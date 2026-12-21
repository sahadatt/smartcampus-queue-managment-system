import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import queueRoutes from './routes/queueRoutes.js';
import { ensureSeeded, maybeAutoAdvance } from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartcampus_sqms';

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1
  });
});

app.use('/api', queueRoutes);

// Serve built React app in production
const clientDist = path.resolve(__dirname, '../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) res.status(404).send('Client build not found. Run npm run build first.');
  });
});

app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 2500 });
    console.log('Connected to MongoDB:', MONGO_URI);
    await ensureSeeded();
  } catch (err) {
    console.warn('MongoDB not reachable, using in-memory fallback store:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`SmartCampus SQMS Server listening on http://localhost:${PORT}`);
  });

  setInterval(() => {
    maybeAutoAdvance().catch(() => {});
  }, 1000);
}

start();
