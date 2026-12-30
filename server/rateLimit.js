const buckets = new Map();

// Clean up expired buckets every 5 minutes to prevent unbounded memory growth
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (!entry || entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function consumeBucket(key, max, windowMs, now) {
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  const remaining = Math.max(0, max - entry.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return {
    allowed: entry.count <= max,
    limit: max,
    remaining,
    retryAfterSeconds
  };
}

export function createRateLimiter({
  name,
  windowMs,
  maxPerIp,
  maxPerUser,
  getUserKey,
  message = 'Too many requests. Please slow down and try again shortly.'
}) {
  return (req, res, next) => {
    const now = Date.now();
    const ip = getClientIp(req);
    const ipResult = consumeBucket(`${name}:ip:${ip}`, maxPerIp, windowMs, now);

    const rawUserKey = typeof getUserKey === 'function' ? getUserKey(req) : '';
    const cleanUserKey = String(rawUserKey || '').trim().toLowerCase();
    const userResult =
      cleanUserKey && maxPerUser > 0
        ? consumeBucket(`${name}:user:${cleanUserKey}`, maxPerUser, windowMs, now)
        : null;

    const strictest =
      userResult && (!userResult.allowed || userResult.remaining < ipResult.remaining)
        ? userResult
        : ipResult;

    res.setHeader('RateLimit-Limit', String(strictest.limit));
    res.setHeader('RateLimit-Remaining', String(strictest.remaining));
    res.setHeader('RateLimit-Reset', String(strictest.retryAfterSeconds));

    if (!ipResult.allowed || (userResult && !userResult.allowed)) {
      const retryAfter = Math.max(
        ipResult.allowed ? 0 : ipResult.retryAfterSeconds,
        userResult && !userResult.allowed ? userResult.retryAfterSeconds : 0
      );
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: `${message} Retry after ${retryAfter}s.`,
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds: retryAfter
      });
    }

    return next();
  };
}

export function resetRateLimit(name, req, getUserKey) {
  const ip = getClientIp(req);
  buckets.delete(`${name}:ip:${ip}`);
  const rawUserKey = typeof getUserKey === 'function' ? getUserKey(req) : '';
  const cleanUserKey = String(rawUserKey || '').trim().toLowerCase();
  if (cleanUserKey) {
    buckets.delete(`${name}:user:${cleanUserKey}`);
  }
}

export function defaultUserKeyFromRequest(req) {
  if (req.admin?.id) return `admin:${req.admin.id}`;
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ') && auth.length > 16) {
    return `bearer:${auth.slice(7, 31)}`;
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (email) return `email:${email}`;
  return '';
}

// General API limiter: 120 req/min per IP, 180 req/min per authenticated user
export const generalApiLimiter = createRateLimiter({
  name: 'api_general',
  windowMs: 60 * 1000,
  maxPerIp: 120,
  maxPerUser: 180,
  getUserKey: defaultUserKeyFromRequest,
  message: 'Too many API requests.'
});

// Token creation / cancellation limiter: 10 req/min per IP, 5 req/min per enrollment/token
export const tokenWriteLimiter = createRateLimiter({
  name: 'token_write',
  windowMs: 60 * 1000,
  maxPerIp: 10,
  maxPerUser: 5,
  getUserKey: (req) => {
    if (req.admin?.id) return `admin:${req.admin.id}`;
    if (req.body?.enrollment) return `enroll:${String(req.body.enrollment).trim().toUpperCase()}`;
    if (req.params?.id) return `token:${req.params.id}`;
    return '';
  },
  message: 'Too many token requests.'
});

// Strict login / registration limiter: 5 attempts per 15 min per IP and per account email
export const authLoginLimiter = createRateLimiter({
  name: 'auth_login',
  windowMs: 15 * 60 * 1000,
  maxPerIp: 5,
  maxPerUser: 5,
  getUserKey: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    return email ? `email:${email}` : '';
  },
  message: 'Too many login attempts.'
});

// Strict registration limiter: 10 attempts per 15 min per IP and 5 per account email
export const authRegisterLimiter = createRateLimiter({
  name: 'auth_register',
  windowMs: 15 * 60 * 1000,
  maxPerIp: 10,
  maxPerUser: 5,
  getUserKey: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    return email ? `email:${email}` : '';
  },
  message: 'Too many registration attempts.'
});

// Strict OTP / password reset limiter: 3 attempts per 15 min per IP and per account email
export const otpLimiter = createRateLimiter({
  name: 'auth_otp',
  windowMs: 15 * 60 * 1000,
  maxPerIp: 3,
  maxPerUser: 3,
  getUserKey: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    return email ? `email:${email}` : '';
  },
  message: 'Too many OTP or password reset requests.'
});

// Strict AI endpoint limiter (ready for any AI routes): 10 req/min per IP and per user
export const aiLimiter = createRateLimiter({
  name: 'ai_endpoint',
  windowMs: 60 * 1000,
  maxPerIp: 10,
  maxPerUser: 10,
  getUserKey: defaultUserKeyFromRequest,
  message: 'Too many AI requests.'
});
