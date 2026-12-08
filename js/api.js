// Supabase se baat karne ka chhota sa client (koi bahari library nahi).
// - Login: /auth/v1/token   - Data: /rest/v1/<table>
import { CONFIG } from './config.js';

export class ApiError extends Error {
  // kind: 'network' (internet nahi) | 'auth' (login ka masla) | 'server' (baqi)
  constructor(kind, message, status = 0, detail = '') {
    super(message);
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

const session = { access: null, refresh: null, expiresAt: 0, onTokens: null };

export const setTokenListener = (fn) => { session.onTokens = fn; };
export const getRefreshToken = () => session.refresh;
export const hasSession = () => !!session.refresh;
export function setRefreshToken(token) { session.refresh = token; session.access = null; session.expiresAt = 0; }
export function clearSession() { session.access = null; session.refresh = null; session.expiresAt = 0; }

async function rawFetch(url, opts) {
  try {
    return await fetch(url, opts);
  } catch {
    throw new ApiError('network', 'network');
  }
}

async function readJSON(res) {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

async function applyTokens(d) {
  session.access = d.access_token;
  session.refresh = d.refresh_token;
  session.expiresAt = Date.now() + (Number(d.expires_in) || 3600) * 1000;
  // Naya refresh token foran mehfooz karein (purana dobara kaam nahi karta).
  if (session.onTokens) await session.onTokens(d.refresh_token);
}

const authHeaders = () => ({ apikey: CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' });

export async function signIn(email, password) {
  const res = await rawFetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: authHeaders(), body: JSON.stringify({ email, password }),
  });
  const data = await readJSON(res);
  if (!res.ok) {
    const bad = [400, 401, 403, 422].includes(res.status);
    throw new ApiError(bad ? 'auth' : 'server', 'sign in failed', res.status, data?.msg || data?.error_description || '');
  }
  await applyTokens(data);
}

let refreshing = null;
export function refreshSession() {
  if (!refreshing) refreshing = doRefresh().finally(() => { refreshing = null; });
  return refreshing;
}
async function doRefresh() {
  if (!session.refresh) throw new ApiError('auth', 'no session');
  const res = await rawFetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST', headers: authHeaders(), body: JSON.stringify({ refresh_token: session.refresh }),
  });
  const data = await readJSON(res);
  if (!res.ok) {
    const bad = [400, 401, 403].includes(res.status);
    throw new ApiError(bad ? 'auth' : 'server', 'refresh failed', res.status, data?.msg || data?.error_description || '');
  }
  await applyTokens(data);
}

async function ensureFresh() {
  if (!session.access || Date.now() > session.expiresAt - 60_000) await refreshSession();
}

async function request(path, { method = 'GET', body, prefer, retry = true } = {}) {
  await ensureFresh();
  const headers = {
    apikey: CONFIG.SUPABASE_KEY,
    Authorization: `Bearer ${session.access}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await rawFetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && retry) {
    await refreshSession();
    return request(path, { method, body, prefer, retry: false });
  }
  const data = await readJSON(res);
  if (!res.ok) {
    const kind = res.status === 401 ? 'auth' : 'server';
    throw new ApiError(kind, 'request failed', res.status, data?.message || '');
  }
  return data;
}

export function rest(table, { method = 'GET', params = {}, body, prefer } = {}) {
  const qs = new URLSearchParams(params).toString();
  return request(`${table}${qs ? `?${qs}` : ''}`, { method, body, prefer });
}

// 1000 se zyada rows ho tou tukron mein mangwana
export async function fetchAll(table, params) {
  const size = 1000;
  const out = [];
  for (let offset = 0; ; offset += size) {
    const rows = await rest(table, { params: { ...params, limit: size, offset } });
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

// Bina login ke (sirf public key) data mangna: hamesha mana hona chahiye.
export async function anonProbe() {
  const res = await rawFetch(`${CONFIG.SUPABASE_URL}/rest/v1/customers?select=id&limit=1`, {
    headers: { apikey: CONFIG.SUPABASE_KEY },
  });
  const data = await readJSON(res);
  return { status: res.status, rows: Array.isArray(data) ? data.length : null };
}
