import { Server } from 'socket.io';

let io = null;

export function initRealtime(httpServer, { authenticateAdminToken } = {}) {
  io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] }
  });

  io.on('connection', async (socket) => {
    socket.join('public_queue');

    const tokenUid = String(socket.handshake.auth?.tokenUid || '').trim();
    if (tokenUid) {
      socket.join(`token:${tokenUid}`);
    }

    const adminJwt = String(socket.handshake.auth?.token || '').trim();
    if (adminJwt && typeof authenticateAdminToken === 'function') {
      try {
        const auth = await authenticateAdminToken(adminJwt);
        if (auth?.safeAdmin) {
          socket.join('admin_room');
        }
      } catch {
        // invalid admin token -> stays in public room only
      }
    }

    socket.on('subscribe:token', (uid) => {
      const clean = String(uid || '').trim();
      if (clean) socket.join(`token:${clean}`);
    });
  });

  return io;
}

export function emitRealtimeUpdate(event = 'queue:updated', payload = {}) {
  if (!io) return;
  const base = { event, serverTime: Date.now() };
  if (payload.counter) base.counter = payload.counter;
  if (payload.etaMeta) base.etaMeta = payload.etaMeta;
  io.to('public_queue').emit('queue:updated', base);
  io.to('admin_room').emit('queue:updated', { ...base, scope: 'admin' });
  if (payload.tokenUid) {
    io.to(`token:${payload.tokenUid}`).emit('queue:updated', { ...base, tokenUid: payload.tokenUid });
  }
}

export function getRealtimeServer() {
  return io;
}
