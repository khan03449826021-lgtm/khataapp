// Awaaz se entry: naam -> maal -> miqdaar -> qeemat bolein, phir tasdeeq karke save.
// Browser ki Web Speech API (Chrome Android) istemal hoti hai. Kuch bhi bina tasdeeq ke save nahi hota.
import * as db from './db.js';
import { t, getLang } from './i18n.js';
import { esc, topbar, page, field, loadingView, errorView, toast, guard, confirmBox, billLabel } from './ui.js';
import { parseQty, parseMoney, lineTotal, normDigits, todayISO, fmtMoney, fmtDate, LIMITS } from './util.js';
import { parseSpokenNumber } from './numwords.js';
import { hasUrdu, urduFor, romanFor } from './products.js';

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
const LANG_KEY = 'khata.voice.lang';
const CODES = { ur: ['ur-PK'], en: ['en-PK', 'en-US'] };

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// { exact, similar[] } — maujooda customers mein naam dhoondhna
export function findCustomers(customers, name) {
  const q = norm(name);
  if (!q) return { exact: null, similar: [] };
  const exact = customers.find((c) => norm(c.name) === q) || null;
  const similar = customers.filter((c) => {
    if (c === exact) return false;
    const n = norm(c.name);
    return n.includes(q) || q.includes(n) || (Math.min(n.length, q.length) >= 4 && lev(n, q) <= 2);
  }).slice(0, 4);
  return { exact, similar };
}

export function productNames(text) {
  const s = String(text || '').trim();
  if (hasUrdu(s)) return { product_name: romanFor(s) || s, product_name_ur: s };
  return { product_name: s, product_name_ur: urduFor(s) || '' };
}

export async function voiceScreen(ctx, preset = {}) {
  ctx.show(loadingView(t('voice_title')));
  let customers, hints;
  try { [customers, hints] = await Promise.all([db.listCustomers(), db.productHints()]); } catch (e) { ctx.show(errorView(e)); return; }

  let vlang = getLang();
  try { const s = localStorage.getItem(LANG_KEY); if (s === 'ur' || s === 'en') vlang = s; } catch { /* ignore */ }

  // preset: save ke baad usi customer/bill par agla maal
  const st = { choice: preset.customerId ? { mode: 'existing', id: preset.customerId } : null, bills: [], billId: preset.billId || '' };
  const presetCustomer = preset.customerId ? customers.find((c) => c.id === preset.customerId) : null;

  const supported = !!SR();
  ctx.show(page(`${topbar(t('voice_title'), '#/')}<main class="screen voice">
    ${preset.saved ? `<div class="card okbox" id="okbox">✅ ${esc(t('voice_saved'))} <a class="link-btn" href="#/customer/${esc(preset.customerId)}">${esc(t('voice_open_khata'))}</a></div>` : ''}
    ${supported ? '' : `<p class="card err-text" id="unsup">${esc(t('voice_unsupported'))}</p>`}
    <div class="seg" role="group" aria-label="${esc(t('voice_lang'))}">
      <button type="button" class="btn small ${vlang === 'ur' ? 'primary' : 'ghost'}" data-vl="ur">اردو</button>
      <button type="button" class="btn small ${vlang === 'en' ? 'primary' : 'ghost'}" data-vl="en">English</button>
    </div>
    <div class="voice-main">
      <button type="button" class="btn mic huge" id="bigmic" aria-label="${esc(t('mic_label'))}" ${supported ? '' : 'disabled'}>🎤</button>
      <p class="voice-prompt" id="prompt" aria-live="polite"></p>
      <p class="muted center-text" id="heard" dir="auto" aria-live="polite"></p>
      <div class="chips" id="alts"></div>
    </div>
    <p class="err-text" id="verr" aria-live="polite"></p>
    <form id="f" class="card form" novalidate>
      ${field(`${t('name')} *`, `<div class="with-mic"><input id="name" dir="auto" maxlength="100" autocomplete="off" value="${esc(presetCustomer?.name)}" ${presetCustomer ? 'readonly' : ''}><button type="button" class="btn mic small-mic" data-mic="name" aria-label="${esc(t('mic_label'))}" ${supported && !presetCustomer ? '' : 'disabled'}>🎤</button></div>`)}
      <div class="chips" id="match"></div>
      ${field(`${t('f_product')} *`, `<div class="with-mic"><input id="product" dir="auto" maxlength="120" autocomplete="off"><button type="button" class="btn mic small-mic" data-mic="product" aria-label="${esc(t('mic_label'))}" ${supported ? '' : 'disabled'}>🎤</button></div>`)}
      <div class="two-col">
        ${field(`${t('f_qty')} *`, `<div class="with-mic"><input id="qty" inputmode="decimal" dir="ltr" autocomplete="off"><button type="button" class="btn mic small-mic" data-mic="qty" aria-label="${esc(t('mic_label'))}" ${supported ? '' : 'disabled'}>🎤</button></div>`)}
        ${field(`${t('f_price')} *`, `<div class="with-mic"><input id="price" inputmode="numeric" dir="ltr" autocomplete="off"><button type="button" class="btn mic small-mic" data-mic="price" aria-label="${esc(t('mic_label'))}" ${supported ? '' : 'disabled'}>🎤</button></div>`)}
      </div>
      <div class="total-box"><span>${esc(t('total_is'))}</span><b id="total">0</b></div>
      ${field(t('f_paid'), `<input id="paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0">`)}
      ${field(t('voice_bill'), `<select id="bill"><option value="">${esc(t('new_bill'))}</option></select>`)}
      <button class="btn primary big" type="submit">${esc(t('save'))}</button>
    </form></main>`));

  const f = document.getElementById('f');
  const $v = (k) => f.querySelector(`#${k}`);
  const err = document.getElementById('verr');
  const promptEl = document.getElementById('prompt');
  const heard = document.getElementById('heard');
  const alts = document.getElementById('alts');
  const matchEl = document.getElementById('match');
  const billSel = $v('bill');
  const FIELDS = ['name', 'product', 'qty', 'price'];

  const refreshTotal = () => {
    const q = parseQty($v('qty').value);
    const p = parseMoney($v('price').value, { max: LIMITS.PRICE });
    document.getElementById('total').textContent = q !== null && p !== null ? fmtMoney(lineTotal(q, p)) : '0';
  };
  const nextEmpty = () => FIELDS.find((k) => !$v(k).value.trim());
  const refreshPrompt = () => {
    const k = nextEmpty();
    promptEl.textContent = k ? t(`voice_say_${k}`) : t('voice_check');
  };

  // ----- customer match -----
  const loadBills = async (customerId) => {
    st.bills = [];
    if (customerId) { try { st.bills = await db.allBills(customerId); } catch { st.bills = []; } }
    const keep = st.billId;
    billSel.innerHTML = `<option value="">${esc(t('new_bill'))}</option>` + st.bills.map((b) =>
      `<option value="${esc(b.id)}" ${b.id === keep ? 'selected' : ''}>${esc(billLabel(b))} · ${fmtDate(b.bill_date)}</option>`).join('');
    billSel.value = st.bills.some((b) => b.id === keep) ? keep : '';
    billSel.disabled = !customerId;
  };
  const chooseExisting = (c) => { st.choice = { mode: 'existing', id: c.id }; st.billId = ''; loadBills(c.id); renderMatch(); };
  const chooseNew = () => { st.choice = { mode: 'new' }; st.billId = ''; loadBills(null); renderMatch(); };
  function renderMatch() {
    if (presetCustomer) { matchEl.innerHTML = `<span class="chip on">✔ ${esc(presetCustomer.name)}</span>`; return; }
    const name = $v('name').value.trim();
    if (!name) { matchEl.innerHTML = ''; st.choice = null; return; }
    const { exact, similar } = findCustomers(customers, name);
    const cands = exact ? [exact, ...similar] : similar;
    if (!cands.length) { st.choice = { mode: 'new' }; matchEl.innerHTML = `<span class="chip on">🆕 ${esc(t('voice_new_cust'))}</span>`; return; }
    if (!st.choice || (st.choice.mode === 'existing' && !cands.some((c) => c.id === st.choice.id))) {
      st.choice = exact ? { mode: 'existing', id: exact.id } : null;
      if (exact) loadBills(exact.id);
    }
    matchEl.innerHTML = cands.map((c) => `<button type="button" class="chip ${st.choice?.mode === 'existing' && st.choice.id === c.id ? 'on' : ''}" data-ex="${esc(c.id)}">👤 ${esc(c.name)} · ${esc(t('voice_use_existing'))}</button>`).join('')
      + `<button type="button" class="chip ${st.choice?.mode === 'new' ? 'on' : ''}" data-new>🆕 ${esc(t('voice_create_new', { name }))}</button>`;
    matchEl.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => chooseExisting(customers.find((c) => c.id === b.dataset.ex))));
    matchEl.querySelector('[data-new]').addEventListener('click', chooseNew);
  }
  $v('name').addEventListener('input', () => { st.choice = null; loadBills(null); renderMatch(); });
  $v('qty').addEventListener('input', refreshTotal);
  $v('price').addEventListener('input', refreshTotal);
  $v('product').addEventListener('input', () => { refreshPrompt(); });
  for (const k of FIELDS) $v(k).addEventListener('input', refreshPrompt);
  billSel.addEventListener('change', () => { st.billId = billSel.value; });
  if (presetCustomer) loadBills(presetCustomer.id).then(() => { billSel.value = st.billId; });
  else billSel.disabled = true;
  renderMatch();

  // ----- sunna -----
  let rec = null;
  let listeningFor = null;
  const bigmic = document.getElementById('bigmic');
  const setListening = (on) => {
    document.querySelectorAll('.mic').forEach((b) => b.classList.toggle('listening', on && (b === bigmic || b.dataset.mic === listeningFor)));
    if (on) promptEl.textContent = t('voice_listening');
  };
  const stopRec = () => { try { rec?.abort(); } catch { /* ignore */ } rec = null; };

  const showAlts = (key, list) => {
    alts.innerHTML = '';
    if (list.length < 2 || (key !== 'name' && key !== 'product')) return;
    list.slice(0, 3).forEach((txt) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dir = 'auto'; b.textContent = txt;
      b.addEventListener('click', () => { $v(key).value = txt; if (key === 'name') { st.choice = null; renderMatch(); } else onProduct(); refreshPrompt(); });
      alts.appendChild(b);
    });
  };
  const onProduct = () => {
    const { product_name } = productNames($v('product').value.trim());
    const h = hints.get(product_name) || hints.get($v('product').value.trim());
    if (h && !$v('price').value.trim()) { $v('price').value = String(h.price); refreshTotal(); }
  };

  function apply(key, list) {
    err.textContent = '';
    if (key === 'qty' || key === 'price') {
      let val = null;
      for (const s of list) { val = parseSpokenNumber(s); if (val !== null && val > 0) break; val = null; }
      if (val === null) { err.textContent = t('voice_num_fail'); return; }
      $v(key).value = String(key === 'price' ? Math.round(val) : val);
      refreshTotal();
    } else {
      $v(key).value = list[0];
      showAlts(key, list);
      if (key === 'name') { st.choice = null; loadBills(null); renderMatch(); } else onProduct();
    }
    refreshPrompt();
  }

  function listen(key, codeIdx = 0) {
    const Ctor = SR();
    if (!Ctor) { err.textContent = t('voice_unsupported'); return; }
    stopRec();
    listeningFor = key;
    alts.innerHTML = ''; heard.textContent = '';
    const r = new Ctor();
    rec = r;
    const codes = CODES[vlang];
    r.lang = codes[codeIdx];
    r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
    let got = false, failed = false;
    r.onstart = () => setListening(true);
    r.onresult = (ev) => {
      const res = ev.results[ev.results.length - 1];
      const list = [...new Set(Array.from(res, (a) => a.transcript.trim()).filter(Boolean))];
      if (!list.length) return;
      heard.textContent = list[0];
      if (res.isFinal) { got = true; apply(key, list); }
    };
    r.onerror = (ev) => {
      failed = true;
      const code = ev.error;
      if (code === 'language-not-supported' && codeIdx + 1 < codes.length) { listen(key, codeIdx + 1); return; }
      const map = { 'not-allowed': 'voice_denied', 'service-not-allowed': 'voice_denied', 'no-speech': 'voice_nospeech', network: 'voice_network', 'language-not-supported': 'voice_lang_unsup', 'audio-capture': 'voice_nomic' };
      if (code !== 'aborted') err.textContent = t(map[code] || 'voice_error');
    };
    r.onend = () => {
      if (rec === r) { rec = null; setListening(false); refreshPrompt(); }
      if (!got && !failed && rec === null && !err.textContent) err.textContent = t('voice_nospeech');
    };
    try { r.start(); } catch { err.textContent = t('voice_error'); setListening(false); }
  }

  bigmic.addEventListener('click', () => { if (rec) { stopRec(); setListening(false); refreshPrompt(); return; } listen(nextEmpty() || 'name'); });
  f.querySelectorAll('[data-mic]').forEach((b) => b.addEventListener('click', () => { if (rec) { stopRec(); setListening(false); } listen(b.dataset.mic); }));
  document.querySelectorAll('[data-vl]').forEach((b) => b.addEventListener('click', () => {
    vlang = b.dataset.vl;
    try { localStorage.setItem(LANG_KEY, vlang); } catch { /* ignore */ }
    document.querySelectorAll('[data-vl]').forEach((x) => { x.classList.toggle('primary', x === b); x.classList.toggle('ghost', x !== b); });
  }));
  window.addEventListener('hashchange', stopRec, { once: true });
  refreshPrompt();

  // ----- save -----
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const name = $v('name').value.trim();
    const product = $v('product').value.trim();
    const qty = parseQty($v('qty').value);
    const price = parseMoney($v('price').value, { max: LIMITS.PRICE });
    const paidRaw = $v('paid').value.trim();
    const paid = paidRaw === '' ? 0 : parseMoney(paidRaw, { allowZero: true });
    if (!name) return void (err.textContent = t('name_required'));
    if (!st.choice) return void (err.textContent = t('voice_choose'));
    if (!product) return void (err.textContent = t('err_product'));
    if (qty === null) return void (err.textContent = t('err_qty'));
    if (price === null) return void (err.textContent = t('err_price'));
    if (paid === null) return void (err.textContent = t('err_paid'));
    const total = lineTotal(qty, price);
    stopRec();
    await guard(f.querySelector('button[type=submit]'), async () => {
      if (paid > total && !(await confirmBox({ message: t('overpay_tx') }))) return;
      const names = productNames(product);
      const data = { tx_date: normDigits(todayISO()), ...names, quantity: qty, unit_price: price, initial_paid: paid };
      let customerId = st.choice.mode === 'existing' ? st.choice.id : null;
      if (!customerId) customerId = (await db.createCustomer({ name, phone: null, address: null, notes: null })).id;
      let billId = st.choice.mode === 'existing' ? st.billId : '';
      if (billId) await db.createTransaction(customerId, billId, data);
      else {
        const nb = await db.createBill(customerId, { bill_date: data.tx_date, note: null });
        billId = nb.id;
        try { await db.createTransaction(customerId, billId, data); } catch (e) {
          try { await db.deleteBill(nb.id); } catch { /* ignore */ }
          throw e;
        }
      }
      toast(t('saved'));
      await voiceScreen(ctx, { customerId, billId, saved: true });
    });
  });
}
