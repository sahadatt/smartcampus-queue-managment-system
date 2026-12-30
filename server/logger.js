import crypto from 'crypto';

const SENSITIVE_KEYS = new Set([
  'password',
  'newpassword',
  'currentpassword',
  'authpassword',
  'token',
  'admintoken',
  'tokenuid',
  'authorization',
  'cookie',
  'secret',
  'jwt',
  'code',
  'verificationcode',
  'resetcodehash',
  'email',
  'phone',
  'mobile',
  'name',
  'enrollment',
  'avatar',
  'mongo_uri',
  'mongouri'
]);

function redactString(str) {
  return String(str)
    .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, 'mongodb$1://[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
}

export function sanitizeLogMeta(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return '[TRUNCATED]';
  if (typeof value === 'string') return redactString(value);
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(String(k).toLowerCase())) {
      clean[k] = '[REDACTED]';
    } else {
      clean[k] = sanitizeLogMeta(v, depth + 1);
    }
  }
  return clean;
}

function writeLog(level, event, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitizeLogMeta(meta)
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const logger = {
  info: (event, meta) => writeLog('info', event, meta),
  warn: (event, meta) => writeLog('warn', event, meta),
  error: (event, meta) => writeLog('error', event, meta)
};

export function requestIdMiddleware(req, res, next) {
  const incoming = String(req.headers['x-request-id'] || '').trim();
  const safeIncoming = /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : '';
  const requestId = safeIncoming || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    if (req.path === '/api/health') return;
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    writeLog(level, 'http_request', {
      requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      ...(req.admin?.role ? { role: req.admin.role } : {})
    });
  });

  next();
}
