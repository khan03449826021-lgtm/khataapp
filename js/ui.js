// Common screen ke tukray: toast, confirm dialog, top bar, error view.
import { t, getLang } from './i18n.js';
import { ApiError } from './api.js';
import { fmtMoney } from './util.js';

// app.js yahan apne functions lagata hai (taake files ek dusre par na ghoomein)
export const bus = { lock: () => {}, authLost: () => {}, retry: () => {}, enter: () => {}, signedOut: () => {} };

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, kind = 'ok') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.appendChild(el);
  const life = kind === 'err' ? 5000 : 2400;
  setTimeout(() => el.classList.add('hide'), life);
  setTimeout(() => el.remove(), life + 400);
}

// Haan/Nahi ka dialog. true = haan.
export function confirmBox({ message, okText, danger = false }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="overlay"><div class="dialog" role="alertdialog" aria-modal="true">
      <p>${esc(message)}</p>
      <div class="dialog-actions">
        <button class="btn ${danger ? 'danger-solid' : 'primary'}" data-ok>${esc(okText || t('ok'))}</button>
        <button class="btn ghost" data-cancel>${esc(t('cancel'))}</button>
      </div></div></div>`;
    const done = (v) => { root.innerHTML = ''; resolve(v); };
    root.querySelector('[data-ok]').onclick = () => done(true);
    root.querySelector('[data-cancel]').onclick = () => done(false);
    root.querySelector('[data-cancel]').focus();
  });
}

export function friendlyError(e) {
  if (e instanceof ApiError) {
    if (e.kind === 'network') return t('err_network');
    if (e.kind === 'auth') return t('err_session');
    return e.detail ? `${t('err_server')} (${e.detail})` : t('err_server');
  }
  return t('err_server');
}

// Save/delete wale button ke liye: dobara dabane se bachao + error dikhana
export async function guard(btn, fn) {
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'auth') { bus.authLost(); return undefined; }
    toast(friendlyError(e), 'err');
    return undefined;
  } finally {
    if (btn) btn.disabled = false;
  }
}

export function mainActions() {
  return `<button class="icon-btn txt" data-act="lang">${esc(t('lang_toggle'))}</button>
    <a class="icon-btn" href="#/settings" aria-label="${esc(t('settings'))}">⚙️</a>
    <button class="icon-btn" data-act="lock" aria-label="${esc(t('lock'))}">🔒</button>`;
}

export function topbar(title, backHref, actions = '') {
  const back = backHref
    ? `<a class="back" href="${esc(backHref)}"><span aria-hidden="true">${t('back_arrow')}</span> ${esc(t('back'))}</a>`
    : '<span class="back-gap"></span>';
  return `<header class="topbar">${back}<h1>${esc(title)}</h1><div class="topbar-actions">${actions}</div></header>`;
}

export const page = (inner, fill = false) => `<div class="page${fill ? ' fill' : ''}">${inner}</div>`;
export const loadingView = (title = '') => page(`${topbar(title, null)}<main class="screen"><p class="muted center-text">${esc(t('loading'))}</p></main>`);

export function errorView(e, backHref = '#/') {
  if (e instanceof ApiError && e.kind === 'auth') bus.authLost();
  return page(`${topbar(t('app_name'), backHref)}<main class="screen"><div class="card">
    <p class="err-text">${esc(friendlyError(e))}</p>
    <button class="btn primary" data-act="retry">${esc(t('retry'))}</button></div></main>`);
}

export function notFoundView(backHref = '#/') {
  return page(`${topbar(t('app_name'), null)}<main class="screen"><div class="card"><p>${esc(t('not_found'))}</p>
    <a class="btn primary" href="${esc(backHref)}">${esc(t('go_home'))}</a></div></main>`);
}

// Baqi raqam ko rang ke saath dikhana: laal = leni hai, hara = barabar, neela = ایڈوانس
export function balanceHTML(b) {
  const n = Number(b) || 0;
  if (n > 0) return `<span class="bal due">${fmtMoney(n)}</span>`;
  if (n < 0) return `<span class="bal adv">${fmtMoney(-n)} ${esc(t('advance'))}</span>`;
  return '<span class="bal clear">0</span>';
}

export const isRTL = () => getLang() === 'ur';

// Form ka ek khana: label + input
export const field = (label, inputHTML, hint = '') =>
  `<label class="field"><span class="field-label">${esc(label)}</span>${inputHTML}${hint ? `<small class="hint">${esc(hint)}</small>` : ''}</label>`;

export const billLabel = (b) => `${t('bill')} ${b.bill_no}`;
