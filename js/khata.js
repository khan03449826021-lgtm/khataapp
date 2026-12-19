// Customer ki khata: bill-wise (har bill ka apna maal aur apna hisaab), naya bill, mal likhna.
import * as db from './db.js';
import { t, getLang } from './i18n.js';
import { CONFIG } from './config.js';
import { esc, topbar, page, field, loadingView, errorView, notFoundView, toast, guard, confirmBox, billLabel } from './ui.js';
import { fmtMoney, fmtDate, fmtQty, todayISO, parseMoney, parseQty, lineTotal, LIMITS, normDigits } from './util.js';
import { displayProduct, urduFor, suggestionNames, pickerGroups } from './products.js';
import { billImage, safeFileName } from './billimage.js';
import { UNITS, unitLabel, cleanUnit } from './units.js';

const rowHTML = (x) => `<a class="row" href="#/tx/${esc(x.id)}">
  <div class="c-date">${fmtDate(x.tx_date)}</div>
  <div class="c-prod" dir="auto"><div>${esc(displayProduct(x, getLang()))}</div>${x.initial_paid > 0 ? `<div class="sub">${esc(t('col_paid'))}: ${fmtMoney(x.initial_paid)}</div>` : ''}</div>
  <div class="c-num">${fmtQty(x.quantity)}${unitLabel(x.unit, getLang()) ? `<div class="sub unit">${esc(unitLabel(x.unit, getLang()))}</div>` : ''}</div>
  <div class="c-num">${fmtMoney(x.unit_price)}</div>
  <div class="c-num c-total">${fmtMoney(x.total_amount)}</div></a>`;

const stateOf = (n) => (n > 0 ? 'due' : n < 0 ? 'adv' : 'clear');

function billHTML(b, lines) {
  const id = esc(b.id);
  const paid = lines.length > 0 && b.balance <= 0;
  return `<section class="bill" data-bill="${id}" data-balance="${b.balance}">
    <div class="bill-head"><span>${esc(billLabel(b))}</span><span class="bill-date" dir="ltr">${fmtDate(b.bill_date)}</span>
      ${paid ? `<span class="badge ok">${esc(t('fully_paid'))}</span>` : ''}
      ${b.note ? `<span class="bill-note" dir="auto">${esc(b.note)}</span>` : ''}</div>
    <div class="sheet" role="table">
      <div class="row head" role="row"><div>${esc(t('col_date'))}</div><div>${esc(t('col_product'))}</div><div>${esc(t('col_qty'))}</div><div>${esc(t('col_price'))}</div><div>${esc(t('col_total'))}</div></div>
      ${lines.length ? lines.map(rowHTML).join('') : `<p class="muted center-text pad-y">${esc(t('no_products'))}</p>`}
    </div>
    <div class="summary bill-sum">
      <div class="sum-box"><span>${esc(t('bill_total_price'))}</span><b>${fmtMoney(b.total_price)}</b></div>
      <div class="sum-box"><span>${esc(t('bill_total_paid'))}</span><b>${fmtMoney(b.total_paid)}</b></div>
      <div class="sum-box remain ${stateOf(b.balance)}"><span>${esc(b.balance < 0 ? t('advance') : t('bill_unpaid'))}</span><b>${fmtMoney(Math.abs(b.balance))}</b></div>
    </div>
    <div class="bill-actions">
      <a class="btn primary" href="#/bill/${id}/add">➕ ${esc(t('add_product'))}</a>
      <button class="btn secondary" type="button" data-dl-bill="${id}">⬇️ ${esc(t('dl_bill'))}</button>
      <a class="btn secondary" href="#/bill/${id}/edit">✏️ ${esc(t('edit'))}</a>
      <button class="btn danger" type="button" data-del-bill="${id}">🗑 ${esc(t('delete'))}</button>
    </div></section>`;
}

const billData = new Map(); // id -> {bill, lines}: "Download bill" ke liye

async function renderBills(bills) {
  if (!bills.length) return '';
  const lines = await db.linesForBills(bills.map((b) => b.id));
  const by = new Map();
  for (const l of lines) { if (!by.has(l.bill_id)) by.set(l.bill_id, []); by.get(l.bill_id).push(l); }
  for (const b of bills) billData.set(b.id, { bill: b, lines: by.get(b.id) || [] });
  return bills.map((b) => billHTML(b, by.get(b.id) || [])).join('');
}

// ---------- Customer Khata ----------
export async function khata(ctx, id) {
  ctx.show(loadingView(''));
  let c, bills, html;
  try {
    [c, bills] = await Promise.all([db.getCustomer(id), db.listBills(id, CONFIG.BILLS_PAGE, 0)]);
    html = await renderBills(bills);
  } catch (e) { ctx.show(errorView(e, '#/customers')); return; }
  if (!c) { ctx.show(notFoundView('#/customers')); return; }

  const bal = c.balance;
  const tel = (c.phone || '').replace(/[^\d+]/g, '');
  const actions = `<button class="icon-btn txt" data-act="lang">${esc(t('lang_toggle'))}</button>
    <a class="icon-btn" href="#/customer/${esc(id)}/edit" aria-label="${esc(t('edit'))}">✏️</a>`;

  ctx.show(page(`${topbar(c.name, '#/customers', actions)}
    <main class="screen fill">
      ${(c.phone || c.address) ? `<div class="contact">${c.phone ? `<a href="tel:${esc(tel)}" dir="ltr">📞 ${esc(c.phone)}</a>` : ''}${c.address ? `<span dir="auto">📍 ${esc(c.address)}</span>` : ''}</div>` : ''}
      <div class="summary">
        <div class="sum-box"><span>${esc(t('total_purchase'))}</span><b>${fmtMoney(c.total_purchases)}</b></div>
        <div class="sum-box"><span>${esc(t('total_paid'))}</span><b>${fmtMoney(c.total_paid)}</b></div>
        <div class="sum-box remain ${stateOf(bal)}" id="remain"><span>${esc(bal < 0 ? t('advance') : t('remaining'))}</span><b>${fmtMoney(Math.abs(bal))}</b></div>
      </div>
      <div class="actions two">
        <a class="btn primary" href="#/customer/${esc(id)}/add">➕ ${esc(t('new_bill'))}</a>
        <a class="btn secondary" href="#/customer/${esc(id)}/pay">💵 ${esc(t('receive_payment'))}</a>
      </div>
      <a class="link-row" href="#/customer/${esc(id)}/payments">🧾 ${esc(t('payment_history'))} ›</a>
      <div class="bills" id="bills">${html}${bills.length ? '' : `<p class="muted center-text pad-y">${esc(t('no_bills'))}</p>`}
        <button class="btn ghost" id="more" ${bills.length < CONFIG.BILLS_PAGE ? 'hidden' : ''}>${esc(t('load_more'))}</button></div>
    </main>`, true));

  let offset = bills.length;
  const more = document.getElementById('more');
  more.addEventListener('click', () => guard(more, async () => {
    const next = await db.listBills(id, CONFIG.BILLS_PAGE, offset);
    more.insertAdjacentHTML('beforebegin', await renderBills(next));
    offset += next.length;
    if (next.length < CONFIG.BILLS_PAGE) more.hidden = true;
  }));

  document.getElementById('bills').addEventListener('click', async (ev) => {
    const dl = ev.target.closest('[data-dl-bill]');
    if (dl) {
      await guard(dl, async () => {
        const d = billData.get(dl.dataset.dlBill);
        if (!d) return;
        const blob = await billImage({ customer: c, bill: d.bill, lines: d.lines, lang: getLang() });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${safeFileName(c.name)}-bill-${d.bill.bill_no}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        toast(t('export_done'));
      });
      return;
    }
    const btn = ev.target.closest('[data-del-bill]');
    if (!btn) return;
    const unpaid = Number(btn.closest('.bill').dataset.balance) || 0;
    const message = unpaid > 0 ? t('delete_bill_unpaid_q', { amt: fmtMoney(unpaid) }) : t('delete_bill_q');
    if (!(await confirmBox({ message, okText: t('yes_delete'), danger: true }))) return;
    await guard(btn, async () => {
      await db.deleteBill(btn.dataset.delBill);
      toast(t('deleted'));
      await khata(ctx, id);
    });
  });
}

// Maal chunne ka dialog. Wapas {ur, en} ya (band karne par) null.
function pickItem(lang) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    const groups = pickerGroups();
    root.innerHTML = `<div class="overlay"><div class="dialog picker" role="dialog" aria-modal="true">
      <div class="picker-head"><h2>${esc(t('pick_title'))}</h2><button type="button" class="btn ghost" data-close>${esc(t('cancel'))}</button></div>
      <div class="picker-body">${groups.map((g) => `<h3>${esc(t(g.key))}</h3><div class="picker-grid">${g.items.map((i) =>
        `<button type="button" class="pick-item" data-en="${esc(i.en)}" data-ur="${esc(i.ur)}">${esc(lang === 'ur' ? i.ur : i.en)}</button>`).join('')}</div>`).join('')}</div>
    </div></div>`;
    const done = (v) => { root.innerHTML = ''; resolve(v); };
    root.querySelector('[data-close]').onclick = () => done(null);
    root.querySelector('.overlay').addEventListener('click', (ev) => {
      if (ev.target.classList.contains('overlay')) return done(null);
      const b = ev.target.closest('.pick-item');
      if (b) done({ en: b.dataset.en, ur: b.dataset.ur });
    });
  });
}

// ---------- Mal likhein / Entry tabdeel ----------
// customerId = naya bill, billId = is bill mein mal, txId = entry tabdeel
export async function txForm(ctx, { customerId, billId, txId }) {
  ctx.show(loadingView(t('add_product_title')));
  let tx = null, bill = null, c, hints;
  try {
    if (txId) {
      tx = await db.getTransaction(txId);
      if (!tx) { ctx.show(notFoundView()); return; }
      customerId = tx.customer_id; billId = tx.bill_id;
    }
    if (billId) {
      bill = await db.getBill(billId);
      if (!bill) { ctx.show(notFoundView()); return; }
      customerId = bill.customer_id;
    }
    [c, hints] = await Promise.all([db.getCustomer(customerId), db.productHints()]);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const editing = !!tx;
  const newBill = !bill;
  const back = `#/customer/${customerId}`;
  const title = editing ? t('edit_tx_title') : newBill ? t('new_bill') : t('add_product_title');
  const names = [...new Set([...hints.keys(), ...suggestionNames()])].slice(0, 120);

  ctx.show(page(`${topbar(title, back)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}${bill ? ` · ${esc(billLabel(bill))}` : ''}</p>
    <form id="f" class="card form" novalidate>
      ${field(t('f_date'), `<input id="date" type="date" value="${esc(tx?.tx_date || todayISO())}">`)}
      ${field(`${t('f_product')} *`, `<div class="with-pick"><input id="product" list="plist" dir="auto" maxlength="120" autocomplete="off" value="${esc(tx?.product_name)}"><button type="button" class="btn pick-btn" id="pickbtn" aria-label="${esc(t('pick_btn'))}">▾</button></div>
        <datalist id="plist">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`)}
      ${field(t('f_product_ur'), `<input id="produr" dir="rtl" lang="ur" maxlength="120" autocomplete="off" value="${esc(tx?.product_name_ur)}">`)}
      ${field(t('f_unit'), `<select id="unit"><option value="">—</option>${UNITS.map(([k]) => `<option value="${k}" ${tx?.unit === k ? 'selected' : ''}>${esc(unitLabel(k, getLang()))}</option>`).join('')}</select>`)}
      <div class="two-col">
        ${field(`${t('f_qty')} *`, `<input id="qty" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(tx ? fmtQty(tx.quantity) : '')}">`)}
        ${field(`${t('f_price')} *`, `<input id="price" inputmode="numeric" dir="ltr" autocomplete="off" value="${esc(tx ? tx.unit_price : '')}">`)}
      </div>
      <div class="total-box"><span>${esc(t('total_is'))}</span><b id="total">0</b></div>
      ${field(t('f_paid'), `<input id="paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0" value="${esc(tx && tx.initial_paid ? tx.initial_paid : '')}">`)}
      <p class="err-text" id="ferr" aria-live="polite"></p>
      <button class="btn primary big" type="submit" data-mode="done">${esc(t('save'))}</button>
      ${editing ? '' : `<button class="btn secondary" type="submit" data-mode="next">${esc(t('save_next'))}</button>`}
      ${editing ? `<button class="btn danger" type="button" id="del">🗑 ${esc(t('delete'))}</button>` : ''}
    </form></main>`));

  const f = document.getElementById('f');
  const $v = (k) => f.querySelector(`#${k}`);
  const err = document.getElementById('ferr');
  let priceTouched = editing;
  let urTouched = editing && !!tx.product_name_ur && tx.product_name_ur !== urduFor(tx.product_name);

  const refreshTotal = () => {
    const q = parseQty($v('qty').value);
    const p = parseMoney($v('price').value, { max: LIMITS.PRICE });
    document.getElementById('total').textContent = q !== null && p !== null ? fmtMoney(lineTotal(q, p)) : '0';
  };
  $v('price').addEventListener('input', () => { priceTouched = true; refreshTotal(); });
  $v('qty').addEventListener('input', refreshTotal);
  $v('produr').addEventListener('input', () => { urTouched = $v('produr').value.trim() !== ''; });
  $v('product').addEventListener('input', () => {
    const name = $v('product').value.trim();
    const h = hints.get(name);
    if (h && !priceTouched) { $v('price').value = String(h.price); refreshTotal(); }
    if (!urTouched) $v('produr').value = (h && h.ur) || urduFor(name) || '';
  });
  refreshTotal();

  // "▾" dabane par maal ki list (Urdu mein): chunte hi naam, Urdu naam aur pichla rate bhar jata hai
  document.getElementById('pickbtn').addEventListener('click', async () => {
    const lang = getLang();
    const picked = await pickItem(lang);
    if (!picked) return;
    $v('product').value = picked.en;
    urTouched = false;
    $v('product').dispatchEvent(new Event('input'));
    $v('qty').focus();
  });

  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const mode = ev.submitter?.dataset.mode === 'next' ? 'next' : 'done';
    const date = $v('date').value;
    const product = $v('product').value.trim();
    const ur = $v('produr').value.trim() || urduFor(product) || '';
    const qty = parseQty($v('qty').value);
    const price = parseMoney($v('price').value, { max: LIMITS.PRICE });
    const paidRaw = $v('paid').value.trim();
    const paid = paidRaw === '' ? 0 : parseMoney(paidRaw, { allowZero: true });
    if (!date) return void (err.textContent = t('err_date'));
    if (!product) return void (err.textContent = t('err_product'));
    if (qty === null) return void (err.textContent = t('err_qty'));
    if (price === null) return void (err.textContent = t('err_price'));
    if (paid === null) return void (err.textContent = t('err_paid'));
    const total = lineTotal(qty, price);

    await guard(ev.submitter || f.querySelector('button[type=submit]'), async () => {
      if (paid > total && !(await confirmBox({ message: t('overpay_tx') }))) return;
      const data = { tx_date: normDigits(date), product_name: product, product_name_ur: ur, quantity: qty, unit_price: price, initial_paid: paid };
      const unit = cleanUnit($v('unit').value);
      if (unit) data.unit = unit; else if (editing && tx.unit) data.unit = null;
      let target = billId;
      if (editing) await db.updateTransaction(txId, data);
      else if (newBill) {
        const nb = await db.createBill(customerId, { bill_date: data.tx_date, note: null });
        target = nb.id;
        try { await db.createTransaction(customerId, nb.id, data); } catch (e) {
          try { await db.deleteBill(nb.id); } catch { /* khali bill reh jaye to bhi theek */ }
          throw e;
        }
      } else await db.createTransaction(customerId, billId, data);
      toast(t('saved'));
      if (mode === 'next' && !editing) {
        if (newBill) { location.replace(`#/bill/${target}/add`); return; }
        hints.set(product, { price, ur });
        $v('product').value = ''; $v('produr').value = ''; $v('qty').value = ''; $v('price').value = ''; $v('paid').value = ''; $v('unit').value = '';
        priceTouched = false; urTouched = false; refreshTotal(); $v('product').focus();
        return;
      }
      location.replace(back);
    });
  });

  document.getElementById('del')?.addEventListener('click', async (ev) => {
    const yes = await confirmBox({ message: t('delete_tx_q'), okText: t('yes_delete'), danger: true });
    if (!yes) return;
    await guard(ev.currentTarget, async () => {
      await db.deleteTransaction(txId);
      toast(t('deleted'));
      location.replace(back);
    });
  });
}

// ---------- Bill tabdeel (tareekh, note, mal ki list, bill mitana) ----------
export async function billForm(ctx, billId) {
  ctx.show(loadingView(t('bill_title')));
  let bill, c, lines;
  try {
    bill = await db.getBill(billId);
    if (!bill) { ctx.show(notFoundView()); return; }
    [c, lines] = await Promise.all([db.getCustomer(bill.customer_id), db.linesForBills([billId])]);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }
  const back = `#/customer/${bill.customer_id}`;

  ctx.show(page(`${topbar(`${t('bill_title')} · ${billLabel(bill)}`, back)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}</p>
    <form id="f" class="card form" novalidate>
      ${field(t('bill_date'), `<input id="date" type="date" value="${esc(bill.bill_date)}">`)}
      ${field(t('bill_note'), `<input id="note" dir="auto" maxlength="120" autocomplete="off" value="${esc(bill.note)}">`)}
      <p class="err-text" id="ferr" aria-live="polite"></p>
      <button class="btn primary big" type="submit">${esc(t('save'))}</button>
    </form>
    <div class="card"><h2>${esc(t('products_in_bill'))}</h2>
      <div class="sheet">${lines.length ? lines.map(rowHTML).join('') : `<p class="muted center-text">${esc(t('no_products'))}</p>`}</div>
      <a class="btn secondary" href="#/bill/${esc(billId)}/add">➕ ${esc(t('add_product'))}</a></div>
    <div class="summary">
      <div class="sum-box"><span>${esc(t('bill_total_price'))}</span><b>${fmtMoney(bill.total_price)}</b></div>
      <div class="sum-box"><span>${esc(t('bill_total_paid'))}</span><b>${fmtMoney(bill.total_paid)}</b></div>
      <div class="sum-box remain ${stateOf(bill.balance)}"><span>${esc(bill.balance < 0 ? t('advance') : t('bill_unpaid'))}</span><b>${fmtMoney(Math.abs(bill.balance))}</b></div>
    </div>
    <button class="btn danger" type="button" id="del">🗑 ${esc(t('delete'))} ${esc(billLabel(bill))}</button>
  </main>`));

  const f = document.getElementById('f');
  const err = document.getElementById('ferr');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const date = f.querySelector('#date').value;
    if (!date) return void (err.textContent = t('err_date'));
    await guard(f.querySelector('button[type=submit]'), async () => {
      await db.updateBill(billId, { bill_date: normDigits(date), note: f.querySelector('#note').value });
      toast(t('saved'));
      location.replace(back);
    });
  });
  document.getElementById('del').addEventListener('click', async (ev) => {
    const message = bill.balance > 0 ? t('delete_bill_unpaid_q', { amt: fmtMoney(bill.balance) }) : t('delete_bill_q');
    if (!(await confirmBox({ message, okText: t('yes_delete'), danger: true }))) return;
    await guard(ev.currentTarget, async () => {
      await db.deleteBill(billId);
      toast(t('deleted'));
      location.replace(back);
    });
  });
}
