import { io } from 'socket.io-client';
import { API_BASE_URL, getAdminToken, getMyTokenUid } from './api.js';

export function subscribeQueueRealtime({ admin = false, onUpdate, onConnectionChange } = {}) {
  let hasConnectedOnce = false;
  const socket = io(API_BASE_URL || window.location.origin, {
    transports: ['websocket', 'polling'],
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    auth: (cb) => {
      const payload = {};
      if (admin) {
        const t = getAdminToken();
        if (t) payload.token = t;
      }
      const uid = getMyTokenUid();
      if (uid) payload.tokenUid = uid;
      cb(payload);
    }
  });

  socket.on('connect', () => {
    onConnectionChange?.(true);
    if (hasConnectedOnce) {
      onUpdate?.({ event: 'socket:reconnected', serverTime: Date.now() });
    }
    hasConnectedOnce = true;
  });

  socket.on('disconnect', () => {
    onConnectionChange?.(false);
  });

  socket.on('queue:updated', (payload) => {
    onUpdate?.(payload);
  });

  return () => {
    socket.disconnect();
  };
}
