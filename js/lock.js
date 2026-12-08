// PIN ka lock. PIN se ek chaabi bani jati hai (PBKDF2) jo phone mein rakhe hue
// login token ko encrypt (AES-GCM) karti hai. Galat PIN = token khulta hi nahi.
// PIN server par nahi jata, aur phone mein bhi sirf encrypted token rehta hai.

const K = {
  salt: 'khata.salt', blob: 'khata.blob', len: 'khata.pinlen',
  fails: 'khata.fails', until: 'khata.lockuntil',
};
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export class PinError extends Error {
  constructor(kind, wait = 0) { super(kind); this.kind = kind; this.wait = wait; }
}

let key = null; // sirf memory mein; app lock hote hi khatam

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150_000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

async function storeToken(token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify({ r: token })));
  ls.set(K.blob, JSON.stringify({ iv: b64(iv), ct: b64(ct) }));
}

export const hasStoredSession = () => !!ls.get(K.blob) && !!ls.get(K.salt);
export const pinLength = () => (Number(ls.get(K.len)) === 6 ? 6 : 4);
export const isUnlocked = () => !!key;

export function lockoutRemaining() {
  const until = Number(ls.get(K.until) || 0);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

// Naya PIN banana (ya badalna) aur token usse encrypt karna
export async function setupPin(pin, refreshToken) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await deriveKey(pin, salt);
  ls.set(K.salt, b64(salt));
  ls.set(K.len, String(pin.length));
  ls.del(K.fails); ls.del(K.until);
  await storeToken(refreshToken);
}

// Naya refresh token aaye to usay bhi encrypt karke rakhna
export async function persistToken(token) {
  if (key) await storeToken(token);
}

// PIN theek ho to token wapas milta hai
export async function unlock(pin) {
  const wait = lockoutRemaining();
  if (wait > 0) throw new PinError('locked', wait);
  const salt = ls.get(K.salt);
  const blob = ls.get(K.blob);
  if (!salt || !blob) throw new PinError('nosession');
  const k = await deriveKey(pin, unb64(salt));
  try {
    const { iv, ct } = JSON.parse(blob);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(ct));
    const token = JSON.parse(new TextDecoder().decode(plain)).r;
    key = k;
    ls.del(K.fails); ls.del(K.until);
    return token;
  } catch {
    const fails = Number(ls.get(K.fails) || 0) + 1;
    ls.set(K.fails, String(fails));
    let w = 0;
    if (fails >= 3) {
      w = Math.min(30 * 2 ** (fails - 3), 600);
      ls.set(K.until, String(Date.now() + w * 1000));
    }
    throw new PinError('wrong', w);
  }
}

export function lockNow() { key = null; }

export function wipe() {
  key = null;
  [K.salt, K.blob, K.len, K.fails, K.until].forEach(ls.del);
}
