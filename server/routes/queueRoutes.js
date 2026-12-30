import { Router } from 'express';
import { emitRealtimeUpdate } from '../realtime.js';
import { hasPermission, PERMISSIONS } from '../rbac.js';
import { authLoginLimiter, authRegisterLimiter, otpLimiter, resetRateLimit, tokenWriteLimiter } from '../rateLimit.js';
import {
  authenticateAdminToken,
  getFullState,
  getPaginatedTokens,
  getDeletedHistoryReport,
  getAdminMe,
  createToken,
  updateToken,
  cancelToken,
  deleteToken,
  callNextToken,
  prevToken,
  previewForwardToken,
  resetQueue,
  updateCounter,
  adminLogin,
  revokeAdminSession,
  updateAdminProfile,
  requestPasswordReset,
  confirmPasswordReset
} from '../store.js';

const router = Router();

const ADMIN_SESSION_COOKIE = 'smartcampus_admin_session';

function parseCookies(cookieHeader) {
  const out = {};
  const raw = String(cookieHeader || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function extractBearerToken(req) {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer !== 'cookie') return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return String(cookies[ADMIN_SESSION_COOKIE] || '').trim();
}

function isHttpsRequest(req) {
  return (
    process.env.NODE_ENV === 'production' ||
    Boolean(req.secure) ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https')
  );
}

function setSessionCookie(req, res, token, maxAgeSec) {
  if (!token) return;
  const secure = isHttpsRequest(req);
  const sameSite = secure ? 'None' : 'Lax';
  const parts = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite}`,
    `Max-Age=${Math.max(60, Number(maxAgeSec || 604800))}`
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const secure = isHttpsRequest(req);
  const sameSite = secure ? 'None' : 'Lax';
  const parts = [
    `${ADMIN_SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    `SameSite=${sameSite}`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requirePermission(...permissions) {
  return async (req, _res, next) => {
    try {
      const token = extractBearerToken(req);
      const auth = await authenticateAdminToken(token);
      if (!auth) {
        throw Object.assign(new Error('Unauthorized. Please sign in as an admin.'), { status: 401 });
      }
      for (const perm of permissions) {
        if (!hasPermission(auth.safeAdmin, perm)) {
          throw Object.assign(
            new Error(`Forbidden: missing required permission (${perm}).`),
            { status: 403 }
          );
        }
      }
      req.admin = auth.safeAdmin;
      req.adminToken = token;
      next();
    } catch (err) {
      next(err);
    }
  };
}

router.get('/state', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(
      await getFullState(extractBearerToken(req), {
        scope: req.query.scope,
        tokenUid: req.query.tokenUid,
        tokenId: req.query.tokenId,
        tokensLimit: req.query.tokensLimit,
        historyLimit: req.query.historyLimit
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get('/tokens', requirePermission(PERMISSIONS.QUEUE_READ), async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(
      await getPaginatedTokens({
        cursor: req.query.cursor,
        limit: req.query.limit,
        status: req.query.status,
        q: req.query.q
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get('/deleted-history', requirePermission(PERMISSIONS.HISTORY_READ), async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await getDeletedHistoryReport({ cursor: req.query.cursor, limit: req.query.limit }));
  } catch (err) {
    next(err);
  }
});

router.post('/tokens', tokenWriteLimiter, async (req, res, next) => {
  try {
    const token = await createToken(req.body);
    emitRealtimeUpdate('token:created', { tokenUid: token?.tokenUid });
    res.status(201).json(token);
  } catch (err) {
    next(err);
  }
});

router.patch('/tokens/:id', requirePermission(PERMISSIONS.TOKEN_UPDATE), async (req, res, next) => {
  try {
    const token = await updateToken(req.params.id, req.body);
    emitRealtimeUpdate('token:updated', { tokenUid: token?.tokenUid });
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.post('/tokens/:id/cancel', tokenWriteLimiter, async (req, res, next) => {
  try {
    const token = await cancelToken(req.params.id);
    emitRealtimeUpdate('token:cancelled', { tokenUid: token?.tokenUid });
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.delete('/tokens/:id', requirePermission(PERMISSIONS.TOKEN_DELETE), async (req, res, next) => {
  try {
    const removed = await deleteToken(req.params.id);
    emitRealtimeUpdate('token:deleted', { tokenUid: removed?.tokenUid });
    res.json(removed);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/call-next', requirePermission(PERMISSIONS.QUEUE_CALL_NEXT), async (_req, res, next) => {
  try {
    res.json(await callNextToken());
  } catch (err) {
    next(err);
  }
});

router.post('/queue/prev', requirePermission(PERMISSIONS.QUEUE_PREV), async (_req, res, next) => {
  try {
    const out = await prevToken();
    emitRealtimeUpdate('queue:prev');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/preview-forward', requirePermission(PERMISSIONS.QUEUE_PREVIEW_FORWARD), async (_req, res, next) => {
  try {
    const out = await previewForwardToken();
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/reset', requirePermission(PERMISSIONS.QUEUE_RESET), async (_req, res, next) => {
  try {
    const out = await resetQueue();
    emitRealtimeUpdate('queue:reset');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.patch('/counter', requirePermission(PERMISSIONS.COUNTER_CONTROL), async (req, res, next) => {
  try {
    const out = await updateCounter(req.body);
    emitRealtimeUpdate('counter:updated', { counter: out });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/login', authLoginLimiter, async (req, res, next) => {
  try {
    const out = await adminLogin(req.body);
    resetRateLimit('auth_login', req, (r) => {
      const email = String(r.body?.email || '').trim().toLowerCase();
      return email ? `email:${email}` : '';
    });
    setSessionCookie(req, res, out.token, out.maxAgeSec);
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/register', authRegisterLimiter, async (req, res, next) => {
  try {
    const out = await adminLogin({ ...req.body, isRegister: true });
    setSessionCookie(req, res, out.token, out.maxAgeSec);
    res.status(201).json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/logout', async (req, res, next) => {
  try {
    await revokeAdminSession(extractBearerToken(req));
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/me', requirePermission(PERMISSIONS.PROFILE_READ), async (req, res, next) => {
  try {
    res.json(await getAdminMe(req.adminToken));
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/profile', requirePermission(PERMISSIONS.PROFILE_UPDATE), async (req, res, next) => {
  try {
    if (req.body?.counter && !hasPermission(req.admin, PERMISSIONS.SETTINGS_UPDATE)) {
      throw Object.assign(
        new Error(`Forbidden: missing required permission (${PERMISSIONS.SETTINGS_UPDATE}).`),
        { status: 403 }
      );
    }
    const out = await updateAdminProfile({ ...req.body, authToken: req.adminToken });
    emitRealtimeUpdate('settings:updated', { counter: out?.counter });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/forgot-password', otpLimiter, async (req, res, next) => {
  try {
    res.json(await requestPasswordReset(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/admin/reset-password', otpLimiter, async (req, res, next) => {
  try {
    const out = await confirmPasswordReset(req.body);
    setSessionCookie(req, res, out.token, out.maxAgeSec);
    res.json(out);
  } catch (err) {
    next(err);
  }
});

export default router;
