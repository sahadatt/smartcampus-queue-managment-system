const MY_TOKEN_KEY = 'smartcampus_my_token_id';

export function getMyTokenId() {
  return localStorage.getItem(MY_TOKEN_KEY) || 'F-006';
}

export function setMyTokenId(id) {
  localStorage.setItem(MY_TOKEN_KEY, id);
}

export function notifyQueueUpdate() {
  try {
    const bc = new BroadcastChannel('smartcampus_queue_v1');
    bc.postMessage({ type: 'state_updated' });
    bc.close();
  } catch {
    // ignore
  }
}

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export const api = {
  getState: () => request('/state'),
  createToken: async (payload) => {
    const token = await request('/tokens', { method: 'POST', body: JSON.stringify(payload) });
    setMyTokenId(token.id);
    notifyQueueUpdate();
    return token;
  },
  updateToken: async (id, payload) => {
    const token = await request(`/tokens/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    notifyQueueUpdate();
    return token;
  },
  cancelToken: async (id) => {
    const token = await request(`/tokens/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
    notifyQueueUpdate();
    return token;
  },
  deleteToken: async (id) => {
    const res = await request(`/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });
    notifyQueueUpdate();
    return res;
  },
  callNext: async () => {
    const res = await request('/queue/call-next', { method: 'POST' });
    notifyQueueUpdate();
    return res;
  },
  prevToken: async () => {
    const res = await request('/queue/prev', { method: 'POST' });
    notifyQueueUpdate();
    return res;
  },
  resetQueue: async () => {
    const res = await request('/queue/reset', { method: 'POST' });
    notifyQueueUpdate();
    return res;
  },
  updateCounter: async (payload) => {
    const res = await request('/counter', { method: 'PATCH', body: JSON.stringify(payload) });
    notifyQueueUpdate();
    return res;
  },
  adminLogin: async (payload) => {
    const res = await request('/admin/login', { method: 'POST', body: JSON.stringify(payload) });
    notifyQueueUpdate();
    return res;
  },
  updateAdminProfile: async (payload) => {
    const res = await request('/admin/profile', { method: 'PATCH', body: JSON.stringify(payload) });
    notifyQueueUpdate();
    return res;
  }
};
