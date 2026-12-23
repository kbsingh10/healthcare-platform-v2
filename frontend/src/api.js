// All data comes from the backend API. Nginx proxies /api/ to the backend container.
const BASE = '/api';
const TOKEN_KEY = 'hc_token';

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

export const tokenStore = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage unavailable */ } },
  clear() { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } },
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = fn => { onUnauthorized = fn; };

async function request(path, options = {}) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(BASE + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError('Cannot reach the server. Please try again shortly.', 0);
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON response */ }
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/login')) onUnauthorized();
    throw new ApiError((data && data.error) || `Request failed (${res.status})`, res.status, data && data.details);
  }
  return data;
}

const qs = params => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return s ? `?${s}` : '';
};
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  health: () => request('/health'),
  register: body => post('/auth/register', body),
  login: body => post('/auth/login', body),
  me: () => request('/auth/me'),
  doctors: (params = {}) => request(`/doctors${qs(params)}`),
  doctor: (id, date) => request(`/doctors/${id}${qs({ date })}`),
  departments: () => request('/departments'),
  appointments: (params = {}) => request(`/appointments${qs(params)}`),
  book: body => post('/appointments', body),
  cancel: id => request(`/appointments/${id}/cancel`, { method: 'PATCH' }),
  setStatus: (id, status) =>
    request(`/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  stats: () => request('/stats'),
};

export const STATUSES = ['Pending', 'Confirmed', 'Cancelled', 'Completed'];

export function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
