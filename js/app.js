// App ka shuru: screens ka rasta (router), auto-lock, language.
import { applyLang, toggleLang, t } from './i18n.js';
import * as api from './api.js';
import * as lock from './lock.js';
import { CONFIG } from './config.js';
import { bus, toast, errorView, notFoundView } from './ui.js';
import { isUUID } from './util.js';
import { showLogin, showPin, rerenderAuth, cleanupPad } from './auth.js';
import { dashboard } from './dashboard.js';
import { customerList, customerForm } from './customers.js';
import { khata, txForm, billForm } from './khata.js';
import { paymentForm, paymentHistory } from './payments.js';
import { settings } from './settings.js';
import { voiceScreen } from './voice.js';

const appEl = document.getElementById('app');
let ready = false;
let routeId = 0;
let hiddenAt = 0;
let listening = false;

const ID = '([0-9a-fA-F-]{36})';
const routes = [
  [/^(?:#\/?)?$/, (ctx) => dashboard(ctx)],
  [/^#\/customers$/, (ctx) => customerList(ctx)],
  [/^#\/customer\/new$/, (ctx) => customerForm(ctx, null)],
  [new RegExp(`^#/customer/${ID}/edit$`), (ctx, id) => customerForm(ctx, id)],
  [new RegExp(`^#/customer/${ID}/add$`), (ctx, id) => txForm(ctx, { customerId: id })],
  [new RegExp(`^#/bill/${ID}/add$`), (ctx, id) => txForm(ctx, { billId: id })],
  [new RegExp(`^#/bill/${ID}/pay$`), (ctx, id) => paymentForm(ctx, { billId: id })],
  [new RegExp(`^#/bill/${ID}/edit$`), (ctx, id) => billForm(ctx, id)],
  [new RegExp(`^#/customer/${ID}/pay$`), (ctx, id) => paymentForm(ctx, { customerId: id })],
  [new RegExp(`^#/customer/${ID}/payments$`), (ctx, id) => paymentHistory(ctx, id)],
  [new RegExp(`^#/customer/${ID}$`), (ctx, id) => khata(ctx, id)],
  [new RegExp(`^#/tx/${ID}$`), (ctx, id) => txForm(ctx, { txId: id })],
  [new RegExp(`^#/payment/${ID}$`), (ctx, id) => paymentForm(ctx, { payId: id })],
  [/^#\/settings$/, (ctx) => settings(ctx)],
  [/^#\/voice$/, (ctx) => voiceScreen(ctx)],
];

async function route() {
  if (!ready) return;
  const id = ++routeId;
  const ctx = {
    show(html) {
      if (id !== routeId) return false;
      appEl.innerHTML = html;
      window.scrollTo(0, 0);
      return true;
    },
  };
  const hash = location.hash;
  for (const [re, fn] of routes) {
    const m = re.exec(hash);
    if (!m) continue;
    if (m[1] && !isUUID(m[1])) { ctx.show(notFoundView()); return; }
    try { await fn(ctx, m[1]); } catch (e) { ctx.show(errorView(e)); }
    return;
  }
  ctx.show(notFoundView());
}

function enterApp(doneMsg) {
  ready = true;
  if (!listening) { window.addEventListener('hashchange', route); listening = true; }
  if (!location.hash) location.replace('#/');
  route();
  if (typeof doneMsg === 'string' && doneMsg) toast(doneMsg);
}

function lockApp() {
  ready = false; routeId++;
  api.clearSession(); lock.lockNow();
  showPin();
}

function authLost() {
  if (!ready && !lock.hasStoredSession()) return;
  ready = false; routeId++;
  lock.wipe(); api.clearSession();
  showLogin(t('err_session'));
}

bus.enter = enterApp;
bus.lock = lockApp;
bus.authLost = authLost;
bus.retry = route;
bus.signedOut = () => {
  ready = false; routeId++;
  history.replaceState(null, '', `${location.pathname}${location.search}#/`); // naye login ke baad shuru ke page se
  showLogin();
};

// Buttons jo har screen par hain: zaban, lock, dobara koshish
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'lang') { toggleLang(); if (ready) route(); else rerenderAuth(); }
  else if (act === 'lock') lockApp();
  else if (act === 'retry') route();
});

// App chhup jaye (doosri app / screen band) aur 1 minute guzre to PIN dobara
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  if (ready && hiddenAt && Date.now() - hiddenAt > CONFIG.AUTOLOCK_MS) lockApp();
});

function boot() {
  applyLang();
  api.setTokenListener((token) => lock.persistToken(token));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  cleanupPad();
  if (lock.hasStoredSession()) showPin();
  else showLogin();
}

boot();
