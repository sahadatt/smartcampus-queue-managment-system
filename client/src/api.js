const MY_TOKEN_KEY = 'smartcampus_my_token_id';
const MY_TOKEN_UID_KEY = 'smartcampus_my_token_uid';
const ADMIN_TOKEN_KEY = 'smartcampus_admin_token';

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token, remember = true) {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    if (token) {
      if (remember) {
        localStorage.setItem(ADMIN_TOKEN_KEY, token);
      } else {
        sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      }
    }
  } catch {
    // ignore
  }
}

export function clearAdminToken() {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function getMyTokenId() {
  try {
    return localStorage.getItem(MY_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getMyTokenUid() {
  try {
    return localStorage.getItem(MY_TOKEN_UID_KEY) || '';
  } catch {
    return '';
  }
}

export function setMyTokenId(id, uid = '') {
  try {
    if (id) localStorage.setItem(MY_TOKEN_KEY, id);
    if (uid) localStorage.setItem(MY_TOKEN_UID_KEY, uid);
  } catch {
    // ignore
  }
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

export const API_BASE_URL = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const token = getAdminToken();
  const hasBody = options.body !== undefined;
  const res = await fetch(`${API_BASE_URL}/api${path}`, {
    credentials: 'include',
    headers: {
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
      ...(token && token !== 'cookie' ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.code = data.code || '';
    const retryHdr = res.headers.get('Retry-After');
    const remHdr = res.headers.get('RateLimit-Remaining');
    const limHdr = res.headers.get('RateLimit-Limit');
    err.retryAfterSeconds =
      Number.isFinite(Number(data.retryAfterSeconds)) && Number(data.retryAfterSeconds) > 0
        ? Number(data.retryAfterSeconds)
        : retryHdr !== null && Number.isFinite(Number(retryHdr))
          ? Number(retryHdr)
          : 0;
    err.remainingAttempts = remHdr !== null && Number.isFinite(Number(remHdr)) ? Number(remHdr) : null;
    err.rateLimit = limHdr !== null && Number.isFinite(Number(limHdr)) ? Number(limHdr) : null;
    throw err;
  }
  return data;
}

const inFlightStateRequests = new Map();

export const api = {
  getState: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.tokenUid) qs.set('tokenUid', params.tokenUid);
    if (params.tokenId) qs.set('tokenId', params.tokenId);
    if (params.tokensLimit) qs.set('tokensLimit', String(params.tokensLimit));
    if (params.historyLimit) qs.set('historyLimit', String(params.historyLimit));
    const query = qs.toString();
    const path = query ? `/state?${query}` : '/state';
    const existing = inFlightStateRequests.get(path);
    if (existing) return existing;
    const req = request(path).finally(() => {
      inFlightStateRequests.delete(path);
    });
    inFlightStateRequests.set(path, req);
    return req;
  },
  getAdminMe: () => request('/admin/me'),
  getTokens: ({ cursor = '', limit = 50, status = '', q = '' } = {}) => {
    const qs = new URLSearchParams();
    if (cursor) qs.set('cursor', cursor);
    if (limit) qs.set('limit', String(limit));
    if (status) qs.set('status', status);
    if (q) qs.set('q', q);
    const query = qs.toString();
    return request(query ? `/tokens?${query}` : '/tokens');
  },
  getDeletedHistory: ({ cursor = '', limit = 100 } = {}) => {
    const qs = new URLSearchParams();
    if (cursor) qs.set('cursor', cursor);
    if (limit) qs.set('limit', String(limit));
    const query = qs.toString();
    return request(query ? `/deleted-history?${query}` : '/deleted-history');
  },
  createToken: async (payload, { saveAsMyToken = false } = {}) => {
    const token = await request('/tokens', { method: 'POST', body: JSON.stringify(payload) });
    if (saveAsMyToken && token?.id) {
      setMyTokenId(token.id, token.tokenUid || '');
    }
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
  previewForward: async () => {
    const res = await request('/queue/preview-forward', { method: 'POST' });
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
  adminLogin: async ({ rememberMe = true, ...payload }) => {
    const res = await request('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ ...payload, rememberMe })
    });
    if (res?.token || res?.id) setAdminToken('cookie', rememberMe);
    notifyQueueUpdate();
    return res;
  },
  adminLogout: async () => {
    try {
      await request('/admin/logout', { method: 'POST' });
    } finally {
      clearAdminToken();
      notifyQueueUpdate();
    }
  },
  updateAdminProfile: async (payload) => {
    const res = await request('/admin/profile', { method: 'PATCH', body: JSON.stringify(payload) });
    if (res?.token) setAdminToken('cookie');
    notifyQueueUpdate();
    return res;
  },
  forgotPassword: (email) =>
    request('/admin/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: async (payload) => {
    const res = await request('/admin/reset-password', { method: 'POST', body: JSON.stringify(payload) });
    if (res?.token || res?.ok) setAdminToken('cookie');
    return res;
  }
};
