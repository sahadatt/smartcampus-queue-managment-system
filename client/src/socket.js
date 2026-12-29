import { io } from 'socket.io-client';
import { API_BASE_URL, getAdminToken, getMyTokenUid } from './api.js';

export function subscribeQueueRealtime({ admin = false, onUpdate } = {}) {
  const socket = io(API_BASE_URL || window.location.origin, {
    transports: ['websocket', 'polling'],
    auth: {
      ...(admin ? { token: getAdminToken() } : {}),
      ...(getMyTokenUid() ? { tokenUid: getMyTokenUid() } : {})
    }
  });

  socket.on('queue:updated', (payload) => {
    onUpdate?.(payload);
  });

  return () => {
    socket.disconnect();
  };
}
