import { Router } from 'express';
import {
  getFullState,
  createToken,
  updateToken,
  cancelToken,
  deleteToken,
  callNextToken,
  prevToken,
  resetQueue,
  updateCounter,
  adminLogin,
  updateAdminProfile
} from '../store.js';

const router = Router();

router.get('/state', async (_req, res, next) => {
  try {
    res.json(await getFullState());
  } catch (err) {
    next(err);
  }
});

router.post('/tokens', async (req, res, next) => {
  try {
    const token = await createToken(req.body);
    res.status(201).json(token);
  } catch (err) {
    next(err);
  }
});

router.patch('/tokens/:id', async (req, res, next) => {
  try {
    const token = await updateToken(req.params.id, req.body);
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.post('/tokens/:id/cancel', async (req, res, next) => {
  try {
    const token = await cancelToken(req.params.id);
    res.json(token);
  } catch (err) {
    next(err);
  }
});

router.delete('/tokens/:id', async (req, res, next) => {
  try {
    const removed = await deleteToken(req.params.id);
    res.json(removed);
  } catch (err) {
    next(err);
  }
});

router.post('/queue/call-next', async (_req, res, next) => {
  try {
    res.json(await callNextToken());
  } catch (err) {
    next(err);
  }
});

router.post('/queue/prev', async (_req, res, next) => {
  try {
    res.json(await prevToken());
  } catch (err) {
    next(err);
  }
});

router.post('/queue/reset', async (_req, res, next) => {
  try {
    res.json(await resetQueue());
  } catch (err) {
    next(err);
  }
});

router.patch('/counter', async (req, res, next) => {
  try {
    res.json(await updateCounter(req.body));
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

router.patch('/admin/profile', async (req, res, next) => {
  try {
    res.json(await updateAdminProfile(req.body));
  } catch (err) {
    next(err);
  }
});

export default router;
