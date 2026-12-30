import { Server } from 'socket.io';

let io = null;
let snapshotProvider = null;

export function initRealtime(httpServer, { authenticateAdminToken, getPublicSnapshot } = {}) {
  snapshotProvider = typeof getPublicSnapshot === 'function' ? getPublicSnapshot : null;
  io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    pingInterval: 25000,
    pingTimeout: 20000
  });

  io.on('connection', async (socket) => {
    const adminJwt = String(socket.handshake.auth?.token || '').trim();
    let isAdmin = false;
    if (adminJwt && typeof authenticateAdminToken === 'function') {
      try {
        const auth = await authenticateAdminToken(adminJwt);
        if (auth?.safeAdmin) {
          isAdmin = true;
        }
      } catch {
        // invalid admin token -> stays in public room only
      }
    }

    socket.join(isAdmin ? 'admin_room' : 'public_queue');

    const tokenUid = String(socket.handshake.auth?.tokenUid || '').trim();
    if (tokenUid) {
      socket.join(`token:${tokenUid}`);
    }

    socket.on('subscribe:token', (uid) => {
      const clean = String(uid || '').trim();
      if (clean) socket.join(`token:${clean}`);
    });
  });

  return io;
}

export async function emitRealtimeUpdate(event = 'queue:updated', payload = {}) {
  if (!io) return;
  const base = { event, serverTime: Date.now() };
  if (payload.counter) base.counter = payload.counter;
  if (payload.etaMeta) base.etaMeta = payload.etaMeta;
  if (payload.tokenUid) base.tokenUid = payload.tokenUid;

  if (payload.snapshot) {
    base.snapshot = payload.snapshot;
  } else if (snapshotProvider) {
    try {
      base.snapshot = await snapshotProvider();
    } catch {
      // fallback to client-side fetch if snapshot provider fails
    }
  }

  io.to('public_queue').emit('queue:updated', base);
  io.to('admin_room').emit('queue:updated', { ...base, scope: 'admin' });
}

export function getRealtimeServer() {
  return io;
}
