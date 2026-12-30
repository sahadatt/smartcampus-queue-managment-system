import { Router } from 'express';
import { emitRealtimeUpdate } from '../realtime.js';
import {
  authenticateAdminToken,
  getFullState,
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
  updateAdminProfile,
  requestPasswordReset,
  confirmPasswordReset
} from '../store.js';

const router = Router();

function extractBearerToken(req) {
  const authHeader = String(req.headers.authorization || '');
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

async function requireAdmin(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    const auth = await authenticateAdminToken(token);
    if (!auth) {
      throw Object.assign(new Error('Unauthorized. Please sign in as an admin.'), { status: 401 });
    }
    req.admin = auth.safeAdmin;
    req.adminToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

router.get('/state', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(
      await getFullState(extractBearerToken(req), {
        scope: req.query.scope,
        tokenUid: req.query.tokenUid,
        tokenId: req.query.tokenId,
        historyLimit: req.query.historyLimit
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get('/deleted-history', requireAdmin, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await getDeletedHistoryReport({ limit: req.query.limit }));
  } catch (err) {
    next(err);
  }
});

router.post('/tokens', async (req, res, next) => {
  try {
    const token = await createToken(req.body);
    emitRealtimeUpdate('token:created', { tokenUid: token?.tokenUid });
    res.status(201).json(token);
  } catch (err) {
    next(err);
  }
});

router.patch('/tokens/:id', requireAdmin, async (req, res, next) => {
  try {
    const token = await updateToken(req.params.id, req.body);
    emitRealtimeUpdate('token:updated', { tokenUid: token?.tokenUid });
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.post('/tokens/:id/cancel', async (req, res, next) => {
  try {
    const token = await cancelToken(req.params.id);
    emitRealtimeUpdate('token:cancelled', { tokenUid: token?.tokenUid });
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.delete('/tokens/:id', requireAdmin, async (req, res, next) => {
  try {
    const removed = await deleteToken(req.params.id);
    emitRealtimeUpdate('token:deleted', { tokenUid: removed?.tokenUid });
    res.json(removed);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/call-next', requireAdmin, async (_req, res, next) => {
  try {
    res.json(await callNextToken());
  } catch (err) {
    next(err);
  }
});

router.post('/queue/prev', requireAdmin, async (_req, res, next) => {
  try {
    const out = await prevToken();
    emitRealtimeUpdate('queue:prev');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/preview-forward', requireAdmin, async (_req, res, next) => {
  try {
    const out = await previewForwardToken();
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/reset', requireAdmin, async (_req, res, next) => {
  try {
    const out = await resetQueue();
    emitRealtimeUpdate('queue:reset');
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.patch('/counter', requireAdmin, async (req, res, next) => {
  try {
    const out = await updateCounter(req.body);
    emitRealtimeUpdate('counter:updated', { counter: out });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/login', async (req, res, next) => {
  try {
    res.json(await adminLogin(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/admin/register', async (req, res, next) => {
  try {
    res.status(201).json(await adminLogin({ ...req.body, isRegister: true }));
  } catch (err) {
    next(err);
  }
});

router.get('/admin/me', requireAdmin, async (req, res, next) => {
  try {
    res.json(await getAdminMe(req.adminToken));
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/profile', requireAdmin, async (req, res, next) => {
  try {
    const out = await updateAdminProfile({ ...req.body, authToken: req.adminToken });
    emitRealtimeUpdate('settings:updated', { counter: out?.counter });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

router.post('/admin/forgot-password', async (req, res, next) => {
  try {
    res.json(await requestPasswordReset(req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/admin/reset-password', async (req, res, next) => {
  try {
    res.json(await confirmPasswordReset(req.body));
  } catch (err) {
    next(err);
  }
});

export default router;
