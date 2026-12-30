import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import queueRoutes from './routes/queueRoutes.js';
import { generalApiLimiter } from './rateLimit.js';
import { logger, requestIdMiddleware } from './logger.js';
import { authenticateAdminToken, ensureSeeded, getPublicSnapshot, maybeAutoAdvance, maybeScheduledOpen } from './store.js';
import { initRealtime } from './realtime.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartcampus_sqms';

const configuredOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)
  : [];

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (configuredOrigins.length === 0 || configuredOrigins.includes(origin.replace(/\/+$/, ''))) {
        return cb(null, true);
      }
      return cb(new Error('CORS origin not allowed'), false);
    },
    credentials: true,
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After', 'X-Request-Id']
  })
);
app.use(requestIdMiddleware);
app.use(express.json({ limit: '5mb' }));

// Rolling 5-minute request & 5xx error tracker for post-deploy health monitoring
const HEALTH_WINDOW_MS = 5 * 60 * 1000;
const requestOutcomes = [];

app.use((req, res, next) => {
  if (req.path === '/api/health') return next();
  res.on('finish', () => {
    const now = Date.now();
    requestOutcomes.push({ ts: now, is5xx: res.statusCode >= 500 });
    while (requestOutcomes.length > 0 && requestOutcomes[0].ts < now - HEALTH_WINDOW_MS) {
      requestOutcomes.shift();
    }
  });
  next();
});

app.get('/api/health', (_req, res) => {
  const now = Date.now();
  while (requestOutcomes.length > 0 && requestOutcomes[0].ts < now - HEALTH_WINDOW_MS) {
    requestOutcomes.shift();
  }
  const requestsInWindow = requestOutcomes.length;
  const errors5xxInWindow = requestOutcomes.filter((r) => r.is5xx).length;
  const errorRatePercent =
    requestsInWindow > 0 ? Number(((errors5xxInWindow / requestsInWindow) * 100).toFixed(2)) : 0;
  const dbConnected = mongoose.connection.readyState === 1;
  const highErrorRate = requestsInWindow >= 10 && errorRatePercent >= 10;
  const isProd = process.env.NODE_ENV === 'production';
  const healthy = !highErrorRate && (!isProd || process.env.SQMS_SKIP_DB === '1' || dbConnected);

  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    dbConnected,
    uptimeSeconds: Math.round(process.uptime()),
    requestsInWindow,
    errors5xxInWindow,
    errorRatePercent,
    ...(highErrorRate ? { reason: 'ERROR_RATE_EXCEEDED' } : !healthy ? { reason: 'DATABASE_DISCONNECTED' } : {})
  });
});

app.use('/api', generalApiLimiter, queueRoutes);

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

app.use((err, req, res, _next) => {
  const status = err.status || 500;
  logger.error('http_error', {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    status,
    message: err.message || 'Internal Server Error'
  });
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    requestId: req.requestId
  });
});

async function start() {
  if (process.env.SQMS_SKIP_DB !== '1') {
    try {
      await mongoose.connect(MONGO_URI, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        maxPoolSize: 20,
        minPoolSize: 2
      });
      logger.info('db_connected', { db: 'mongodb' });
      await ensureSeeded();
    } catch (err) {
      logger.warn('db_fallback_memory', { reason: err.message });
    }
  }

  const httpServer = http.createServer(app);
  initRealtime(httpServer, { authenticateAdminToken, getPublicSnapshot });

  httpServer.listen(PORT, () => {
    const addr = httpServer.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
    logger.info('server_started', {
      port: actualPort,
      message: `SmartCampus SQMS Server listening on http://localhost:${actualPort}`
    });
  });

  setInterval(() => {
    maybeScheduledOpen()
      .then(() => maybeAutoAdvance())
      .catch(() => {});
  }, 1000);
}

start();
