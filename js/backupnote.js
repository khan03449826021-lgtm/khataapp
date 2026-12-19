// Backup ki yaad-dahani. Sirf is phone ke browser mein do tareekhein yaad rakhta hai:
// "ap ka pehla istemal" aur "aakhri JSON backup". Hisaab ka koi data yahan nahi.
const K = { first: 'khata.firstuse', last: 'khata.lastbackup' };
export const REMIND_DAYS = 7;
const DAY = 86_400_000;
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

export function markFirstUse(now = Date.now()) {
  if (!ls.get(K.first)) ls.set(K.first, String(now));
}
export function markBackup(now = Date.now()) { ls.set(K.last, String(now)); }

// null = abhi yaad dilane ki zaroorat nahi; warna { days, never }
// days = pichle backup ko (ya backup na ho to pehle istemal ko) kitne din hue
export function backupDue(now = Date.now()) {
  const last = Number(ls.get(K.last)) || 0;
  const first = Number(ls.get(K.first)) || 0;
  const base = last || first;
  if (!base) return null;
  const days = Math.floor((now - base) / DAY);
  return days >= REMIND_DAYS ? { days, never: !last } : null;
}
