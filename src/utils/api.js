// API helper: talks to the FastAPI backend (sign in, analyses, admin) and shapes results for the UI.
const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
const TOKEN_KEY = 'nv_token';

// ---------------------------------------------------------------- token + errors
export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
export const setToken = (token) => {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* ignore */ }
};
export const clearToken = () => {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
};

let unauthorizedHandler = null;
export const setUnauthorizedHandler = (fn) => { unauthorizedHandler = fn; };

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const detailText = (detail) => {
  if (!detail) return null;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]) {
    const field = Array.isArray(detail[0].loc) ? detail[0].loc[detail[0].loc.length - 1] : '';
    return field ? `${field}: ${detail[0].msg}` : detail[0].msg;
  }
  if (typeof detail.message === 'string') {
    const first = Array.isArray(detail.errors) && detail.errors[0] ? ` (${detail.errors[0].error})` : '';
    return detail.message + first;
  }
  return null;
};

async function request(path, { method = 'GET', json, form, timeoutMs = 30000, blob = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body, signal: controller.signal });
  } catch (e) {
    throw new ApiError(
      e.name === 'AbortError'
        ? 'The request took too long. Please try again.'
        : 'Cannot reach the server. Please check that the backend is running.',
      0
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.status === 401 && token && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(detailText(data && data.detail) || `Server error (${res.status}). Please try again.`, res.status);
  }
  if (blob) return res.blob();
  try { return await res.json(); } catch { return null; }
}

// ---------------------------------------------------------------- auth
export const apiConfig = () => request('/auth/config');
export const apiSignup = (name, email, password, username) =>
  request('/auth/signup', { method: 'POST', json: { name, email, password, username } });
export const apiLogin = (email, password) => request('/auth/login', { method: 'POST', json: { email, password } });
export const apiGoogleLogin = (credential) => request('/auth/google', { method: 'POST', json: { credential } });
export const apiLogout = () => request('/auth/logout', { method: 'POST' });
export const apiMe = () => request('/auth/me');
export const apiUpdateMe = (fields) => request('/auth/me', { method: 'PATCH', json: fields });
export const apiChangePassword = (current_password, new_password) =>
  request('/auth/change-password', { method: 'POST', json: { current_password, new_password } });

// ---------------------------------------------------------------- analyses
export const apiMyAnalyses = () => request('/analyses');
export const apiDeleteAnalysis = (id) => request(`/analyses/${id}`, { method: 'DELETE' });
export const apiAudioBlob = (id, index) => request(`/analyses/${id}/audio/${index}`, { blob: true });

// ---------------------------------------------------------------- admin
export const apiAdminStats = () => request('/admin/stats');
export const apiAdminUsers = (q = '') => request(`/admin/users?q=${encodeURIComponent(q)}`);
export const apiAdminCreateUser = (fields) => request('/admin/users', { method: 'POST', json: fields });
export const apiAdminUpdateUser = (id, fields) => request(`/admin/users/${id}`, { method: 'PATCH', json: fields });
export const apiAdminDeleteUser = (id) => request(`/admin/users/${id}`, { method: 'DELETE' });
export const apiAdminAnalyses = (params = {}) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)).toString();
  return request(`/admin/analyses${qs ? `?${qs}` : ''}`);
};
export const apiAdminActivity = (limit = 200, action = '') =>
  request(`/admin/activity?limit=${limit}${action ? `&action=${encodeURIComponent(action)}` : ''}`);
export const apiAdminSettings = () => request('/admin/settings');
export const apiAdminSaveSettings = (settings) => request('/admin/settings', { method: 'PUT', json: settings });
export const apiAdminContent = () => request('/admin/content');
export const apiAdminSaveContent = (items) => request('/admin/content', { method: 'PUT', json: { items } });
export const apiAdminDocuments = () => request('/admin/documents');
export const apiAdminUploadDocument = (file, title, status) => {
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('title', title || '');
  form.append('status', status || 'Draft');
  return request('/admin/documents', { method: 'POST', form, timeoutMs: 120000 });
};
export const apiAdminUpdateDocument = (id, fields) => request(`/admin/documents/${id}`, { method: 'PATCH', json: fields });
export const apiAdminDeleteDocument = (id) => request(`/admin/documents/${id}`, { method: 'DELETE' });
export const apiAdminDocumentBlob = (id) => request(`/admin/documents/${id}/download`, { blob: true });

// ---------------------------------------------------------------- result shaping
export const STATUS_INFO = {
  'Likely PD': {
    color: '#ef4444',
    risk: 'High',
    recommendation:
      "The voice patterns resemble those seen in Parkinson's disease. This is only a screening result, not a diagnosis. Please consult a neurologist.",
  },
  Inconclusive: {
    color: '#f59e0b',
    risk: 'Moderate',
    recommendation:
      'The result is not clear. Try again with clear recordings of more vowels (a, e, i, o, u) in a quiet room, or consult a doctor if you have concerns.',
  },
  'Likely Healthy': {
    color: '#10b981',
    risk: 'Low',
    recommendation:
      "No strong Parkinson's-like voice patterns were found. This does not rule out the disease. Please consult a doctor if you have symptoms.",
  },
};
export const STATUS_LIST = ['Likely Healthy', 'Inconclusive', 'Likely PD'];
export const statusColor = (status) => (STATUS_INFO[status] || { color: '#6b7280' }).color;

// Works for the /predict response and for stored analyses (/analyses, /admin/analyses).
export function toPrediction(data) {
  const info = STATUS_INFO[data.status] || STATUS_INFO.Inconclusive;
  const t = data.threshold || {};
  return {
    id: data.id,
    createdAt: data.created_at || null,
    status: data.status,
    statusColor: info.color,
    risk: info.risk,
    recommendation: info.recommendation,
    score: data.score,
    scorePercent: Math.round(data.score * 100),
    recordings: data.recordings || [],
    errors: data.errors || [],
    threshold: { low: t.likely_healthy_below ?? 0.35, high: t.likely_pd_above ?? 0.55 },
    disclaimer: data.disclaimer || 'This is a screening aid, not a medical diagnosis. Please consult a qualified neurologist for evaluation.',
    userName: data.user_name || null,
    userEmail: data.user_email || null,
  };
}

// items: [{ blob: Blob|File, name: string }]
export async function analyzeVoice(items) {
  const form = new FormData();
  items.forEach((it) => form.append('files', it.blob, it.name));
  const data = await request('/predict', { method: 'POST', form, timeoutMs: 120000 });
  return toPrediction(data);
}

// ---------------------------------------------------------------- date helpers (server times are UTC)
const toDate = (iso) => new Date(iso);
export const formatDate = (iso) => (iso ? toDate(iso).toLocaleDateString('en-CA') : '');
export const formatTime = (iso) =>
  iso ? toDate(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';
export const formatDateTime = (iso) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : '');

export const ACTION_LABELS = {
  signup: 'Created an account',
  login: 'Signed in',
  google_login: 'Signed in with Google',
  google_linked: 'Linked Google to account',
  login_failed: 'Failed sign-in attempt',
  login_blocked: 'Blocked account tried to sign in',
  logout: 'Signed out',
  analysis: 'Ran a voice analysis',
  analysis_deleted: 'Deleted an analysis',
  profile_updated: 'Updated profile',
  password_changed: 'Changed password',
  password_change_failed: 'Failed password change',
  admin_seeded: 'Admin account set up',
  admin_create_user: 'Admin created a user',
  admin_update_user: 'Admin updated a user',
  admin_delete_user: 'Admin deleted a user',
  admin_settings: 'Admin changed settings',
  admin_content: 'Admin changed content',
  admin_document_upload: 'Admin uploaded a document',
  admin_document_update: 'Admin updated a document',
  admin_document_delete: 'Admin deleted a document',
};

export const timeAgo = (iso) => {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86400)} d ago`;
};
