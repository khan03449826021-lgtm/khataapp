// Sirf hisaab-kitaab aur chhote helpers. Is file mein DOM ya network nahi hai,
// isliye isay aasani se test kiya ja sakta hai.

export const LIMITS = { PRICE: 10_000_000, AMOUNT: 1_000_000_000, QTY: 100_000 };

// Urdu/Arabic/Persian hindsay -> 0-9
export function normDigits(s) {
  return String(s ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',');
}

const cleanNumber = (s) => normDigits(s).replace(/[\s,]/g, '');

// Poore rupay (integer). Ghalat ho to null.
export function parseMoney(s, { max = LIMITS.AMOUNT, allowZero = false } = {}) {
  const t = cleanNumber(s);
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isSafeInteger(n) || n > max) return null;
  if (n === 0 && !allowZero) return null;
  return n;
}

// Miqdaar: 0 se zyada, 3 decimal tak.
export function parseQty(s) {
  const t = cleanNumber(s);
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  if (!(n > 0) || n > LIMITS.QTY) return null;
  return n;
}

// Line Total = Quantity x Unit Price, poore rupay mein (0.5 upar). Integer hisaab:
// float ki ghalti nahi. Database ka trigger bhi yahi karta hai.
export function lineTotal(qty, price) {
  const milli = Math.round(Number(qty) * 1000);
  return Number((BigInt(milli) * BigInt(price) + 500n) / 1000n);
}

// Database ke view jaisa hi hisaab (tests ke liye).
export function summarize(transactions, payments) {
  const tx = transactions.filter((x) => !x.is_deleted);
  const pay = payments.filter((x) => !x.is_deleted);
  const total_purchases = tx.reduce((a, x) => a + x.total_amount, 0);
  const total_paid =
    tx.reduce((a, x) => a + (x.initial_paid || 0), 0) + pay.reduce((a, x) => a + x.amount, 0);
  return { total_purchases, total_paid, balance: total_purchases - total_paid };
}

export const fmtMoney = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);
export const fmtQty = (q) => String(Number(q));

// Aaj ki tareekh, phone ke apne waqt (timezone) ke mutabiq: YYYY-MM-DD
export function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 2026-12-05 -> 05/12/26
export function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : '';
}

export const isUUID = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || '');
export const digitsOnly = (s) => normDigits(s).replace(/\D/g, '');

// Naam ya phone se talash
export function matchCustomer(c, q) {
  const nq = normDigits(q).trim().toLowerCase();
  if (!nq) return true;
  if ((c.name || '').toLowerCase().includes(nq)) return true;
  const qd = digitsOnly(nq);
  return qd.length > 0 && digitsOnly(c.phone).includes(qd);
}

export function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  // Excel formula injection se bachao: = + - @ se shuru hone wale text ke aage '
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
export const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
