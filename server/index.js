import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import queueRoutes from './routes/queueRoutes.js';
import { authenticateAdminToken, ensureSeeded, getPublicSnapshot, maybeAutoAdvance, maybeScheduledOpen } from './store.js';
import { initRealtime } from './realtime.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartcampus_sqms';

const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : '*';

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '5mb' }));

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
app.get('/', (_req, res, next) => {
  if (fs.existsSync(path.join(clientDist, 'index.html'))) return next();
  res.json({ ok: true, service: 'SmartCampus SQMS API' });
});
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
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
      minPoolSize: 2
    });
    console.log('Connected to MongoDB:', MONGO_URI);
    await ensureSeeded();
  } catch (err) {
    console.warn('MongoDB not reachable, using in-memory fallback store:', err.message);
  }

  const httpServer = http.createServer(app);
  initRealtime(httpServer, { authenticateAdminToken, getPublicSnapshot });

  httpServer.listen(PORT, () => {
    console.log(`SmartCampus SQMS Server listening on http://localhost:${PORT}`);
  });

  setInterval(() => {
    maybeScheduledOpen()
      .then(() => maybeAutoAdvance())
      .catch(() => {});
  }, 1000);
}

start();
