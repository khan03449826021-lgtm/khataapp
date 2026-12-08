// Login (sirf pehli baar) aur PIN wali screens.
import { t } from './i18n.js';
import * as api from './api.js';
import * as lock from './lock.js';
import { esc, bus, confirmBox, friendlyError } from './ui.js';

const root = () => document.getElementById('app');
let padCleanup = null;
let current = () => {};

export const rerenderAuth = () => current();
export function cleanupPad() {
  if (padCleanup) { padCleanup(); padCleanup = null; }
}

const langBtn = () => `<div class="langrow"><button class="icon-btn txt dark" data-act="lang">${esc(t('lang_toggle'))}</button></div>`;

// ---------- Email + password (sirf ek baar) ----------
export function showLogin(msg = '') {
  cleanupPad();
  current = () => showLogin(msg);
  root().innerHTML = `<div class="page"><main class="screen center-screen">
    ${langBtn()}
    <div class="logo">📒</div>
    <h1 class="big-title">${esc(t('app_name'))}</h1>
    <p class="muted center-text">${esc(t('setup_hint'))}</p>
    <p class="err-text center-text" id="lmsg" aria-live="polite">${esc(msg)}</p>
    <form id="loginf" class="card form" novalidate>
      <label class="field"><span class="field-label">${esc(t('email'))}</span>
        <input id="email" type="email" autocomplete="username" inputmode="email" dir="ltr" autocapitalize="none" spellcheck="false"></label>
      <label class="field"><span class="field-label">${esc(t('password'))}</span>
        <input id="pw" type="password" autocomplete="current-password" dir="ltr"></label>
      <button class="btn primary big" type="submit">${esc(t('sign_in'))}</button>
    </form></main></div>`;
  const form = root().querySelector('#loginf');
  const out = root().querySelector('#lmsg');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = form.querySelector('#email').value.trim();
    const pw = form.querySelector('#pw').value;
    if (!email || !pw) { out.textContent = t('fill_all'); return; }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; out.textContent = '';
    try {
      await api.signIn(email, pw);
      showSetPin({});
    } catch (e) {
      out.textContent = e.kind === 'auth' ? t('err_login') : friendlyError(e);
      btn.disabled = false;
    }
  });
}

// ---------- PIN ka keypad ----------
function pinPad({ title, subtitle = '', length, onComplete, extra = '', msg = '' }) {
  cleanupPad();
  let val = '';
  let busy = false;
  root().innerHTML = `<div class="page"><main class="screen center-screen pinscreen">
    ${langBtn()}
    <div class="logo">🔒</div>
    <h1 class="big-title">${esc(title)}</h1>
    <p class="muted center-text">${esc(subtitle)}</p>
    <div class="dots" id="dots" dir="ltr">${'<i></i>'.repeat(length)}</div>
    <p class="err-text center-text" id="pmsg" aria-live="polite">${esc(msg)}</p>
    <div class="pad" dir="ltr">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}
      <button type="button" data-k="back" aria-label="backspace">⌫</button>
      <button type="button" data-k="0">0</button><span></span>
    </div>${extra}</main></div>`;
  const dots = [...root().querySelectorAll('#dots i')];
  const pmsg = root().querySelector('#pmsg');
  const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < val.length));
  const ctl = { reset(m = '') { val = ''; paint(); pmsg.textContent = m; } };

  const press = async (k) => {
    if (busy) return;
    if (k === 'back') { val = val.slice(0, -1); paint(); return; }
    if (val.length >= length) return;
    val += k; pmsg.textContent = ''; paint();
    if (val.length === length) {
      busy = true;
      try { await onComplete(val, ctl); } catch (e) { ctl.reset(friendlyError(e)); } finally { busy = false; }
    }
  };
  root().querySelector('.pad').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-k]');
    if (b) press(b.dataset.k);
  });
  const onKey = (ev) => {
    if (/^\d$/.test(ev.key)) press(ev.key);
    else if (ev.key === 'Backspace') press('back');
  };
  document.addEventListener('keydown', onKey);
  padCleanup = () => document.removeEventListener('keydown', onKey);
  return ctl;
}

// ---------- Naya PIN banana / badalna ----------
export function showSetPin(opts = {}) {
  cleanupPad();
  current = () => showSetPin(opts);
  root().innerHTML = `<div class="page"><main class="screen center-screen">
    ${langBtn()}
    <div class="logo">🔒</div>
    <h1 class="big-title">${esc(t('set_pin'))}</h1>
    <p class="muted center-text">${esc(t('pin_len_hint'))}</p>
    <div class="actions two">
      <button class="btn primary big" data-len="4">${esc(t('digits4'))}</button>
      <button class="btn secondary big" data-len="6">${esc(t('digits6'))}</button>
    </div>
    ${opts.cancelHref ? `<a class="btn ghost" href="${esc(opts.cancelHref)}" data-cancel-pin>${esc(t('cancel'))}</a>` : ''}
  </main></div>`;
  root().querySelectorAll('[data-len]').forEach((b) =>
    b.addEventListener('click', () => askNewPin(Number(b.dataset.len), opts)));
  root().querySelector('[data-cancel-pin]')?.addEventListener('click', () => { cleanupPad(); bus.enter(); });
}

function askNewPin(len, opts, msg = '') {
  current = () => askNewPin(len, opts, msg);
  pinPad({
    title: t('set_pin'), length: len, msg,
    onComplete: (pin1) => {
      pinPad({
        title: t('confirm_pin'), length: len,
        onComplete: async (pin2) => {
          if (pin1 !== pin2) { askNewPin(len, opts, t('pin_mismatch')); return; }
          await lock.setupPin(pin1, api.getRefreshToken());
          cleanupPad();
          bus.enter(opts.doneMsg);
        },
      });
    },
  });
}

// ---------- Roz ka PIN ----------
export function showPin(msg = '') {
  cleanupPad();
  current = () => showPin(msg);
  const wait = lock.lockoutRemaining();
  const ctl = pinPad({
    title: t('enter_pin'), length: lock.pinLength(),
    msg: wait > 0 ? t('pin_wait', { s: wait }) : msg,
    extra: `<button type="button" class="link-btn" id="forgot">${esc(t('forgot_pin'))}</button>`,
    onComplete: async (pin, c) => {
      let token;
      try {
        token = await lock.unlock(pin);
      } catch (e) {
        if (e instanceof lock.PinError) {
          if (e.kind === 'nosession') { showLogin(); return; }
          if (e.kind === 'locked') { c.reset(t('pin_wait', { s: e.wait })); return; }
          c.reset(e.wait ? `${t('wrong_pin')} - ${t('pin_wait', { s: e.wait })}` : t('wrong_pin'));
          return;
        }
        throw e;
      }
      api.setRefreshToken(token);
      try {
        await api.refreshSession();
      } catch (e) {
        lock.lockNow(); api.clearSession();
        if (e.kind === 'auth') { lock.wipe(); showLogin(t('err_session')); return; }
        c.reset(friendlyError(e));
        return;
      }
      cleanupPad();
      bus.enter();
    },
  });
  void ctl;
  root().querySelector('#forgot').addEventListener('click', async () => {
    const yes = await confirmBox({ message: t('forgot_pin_msg'), okText: t('yes_continue') });
    if (!yes) return;
    lock.wipe(); api.clearSession(); showLogin();
  });
}
