// Customer ki Khata (Excel jaisi sheet) aur "mal likhein" ka form.
import * as db from './db.js';
import { t } from './i18n.js';
import { CONFIG } from './config.js';
import { esc, topbar, page, field, loadingView, errorView, notFoundView, toast, guard, confirmBox } from './ui.js';
import { fmtMoney, fmtDate, fmtQty, todayISO, parseMoney, parseQty, lineTotal, LIMITS, normDigits } from './util.js';

const rowHTML = (x) => `<a class="row" href="#/tx/${esc(x.id)}">
  <div class="c-date">${fmtDate(x.tx_date)}</div>
  <div class="c-prod" dir="auto"><div>${esc(x.product_name)}</div>${x.initial_paid > 0 ? `<div class="sub">${esc(t('col_paid'))}: ${fmtMoney(x.initial_paid)}</div>` : ''}</div>
  <div class="c-num">${fmtQty(x.quantity)}</div>
  <div class="c-num">${fmtMoney(x.unit_price)}</div>
  <div class="c-num c-total">${fmtMoney(x.total_amount)}</div></a>`;

// ---------- Customer Khata ----------
export async function khata(ctx, id) {
  ctx.show(loadingView(''));
  let c, rows;
  try {
    [c, rows] = await Promise.all([db.getCustomer(id), db.listTransactions(id, CONFIG.PAGE_SIZE, 0)]);
  } catch (e) { ctx.show(errorView(e, '#/customers')); return; }
  if (!c) { ctx.show(notFoundView('#/customers')); return; }

  const bal = c.balance;
  const cls = bal > 0 ? 'due' : bal < 0 ? 'adv' : 'clear';
  const tel = (c.phone || '').replace(/[^\d+]/g, '');

  ctx.show(page(`${topbar(c.name, '#/customers', `<a class="icon-btn" href="#/customer/${esc(id)}/edit" aria-label="${esc(t('edit'))}">✏️</a>`)}
    <main class="screen fill">
      ${(c.phone || c.address) ? `<div class="contact">${c.phone ? `<a href="tel:${esc(tel)}" dir="ltr">📞 ${esc(c.phone)}</a>` : ''}${c.address ? `<span dir="auto">📍 ${esc(c.address)}</span>` : ''}</div>` : ''}
      <div class="summary">
        <div class="sum-box"><span>${esc(t('total_purchase'))}</span><b>${fmtMoney(c.total_purchases)}</b></div>
        <div class="sum-box"><span>${esc(t('total_paid'))}</span><b>${fmtMoney(c.total_paid)}</b></div>
        <div class="sum-box remain ${cls}" id="remain"><span>${esc(bal < 0 ? t('advance') : t('remaining'))}</span><b>${fmtMoney(Math.abs(bal))}</b></div>
      </div>
      <div class="actions two">
        <a class="btn primary" href="#/customer/${esc(id)}/add">➕ ${esc(t('add_product'))}</a>
        <a class="btn secondary" href="#/customer/${esc(id)}/pay">💵 ${esc(t('receive_payment'))}</a>
      </div>
      <a class="link-row" href="#/customer/${esc(id)}/payments">🧾 ${esc(t('payment_history'))} ›</a>
      <div class="sheet-wrap"><div class="sheet" role="table">
        <div class="row head" role="row"><div>${esc(t('col_date'))}</div><div>${esc(t('col_product'))}</div><div>${esc(t('col_qty'))}</div><div>${esc(t('col_price'))}</div><div>${esc(t('col_total'))}</div></div>
        <div id="rows">${rows.map(rowHTML).join('')}</div>
        ${rows.length ? '' : `<p class="muted center-text pad-y">${esc(t('no_rows'))}</p>`}
        <button class="btn ghost" id="more" ${rows.length < CONFIG.PAGE_SIZE ? 'hidden' : ''}>${esc(t('load_more'))}</button>
      </div></div>
    </main>`, true));

  let offset = rows.length;
  const more = document.getElementById('more');
  more.addEventListener('click', () => guard(more, async () => {
    const next = await db.listTransactions(id, CONFIG.PAGE_SIZE, offset);
    document.getElementById('rows').insertAdjacentHTML('beforeend', next.map(rowHTML).join(''));
    offset += next.length;
    if (next.length < CONFIG.PAGE_SIZE) more.hidden = true;
  }));
}

// ---------- Mal likhein / Entry tabdeel ----------
export async function txForm(ctx, { customerId, txId }) {
  ctx.show(loadingView(t('add_product_title')));
  let tx = null, c, hints;
  try {
    if (txId) {
      tx = await db.getTransaction(txId);
      if (!tx) { ctx.show(notFoundView()); return; }
      customerId = tx.customer_id;
    }
    [c, hints] = await Promise.all([db.getCustomer(customerId), db.productHints()]);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const editing = !!tx;
  const back = `#/customer/${customerId}`;
  ctx.show(page(`${topbar(editing ? t('edit_tx_title') : t('add_product_title'), back)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}</p>
    <form id="f" class="card form" novalidate>
      ${field(t('f_date'), `<input id="date" type="date" value="${esc(tx?.tx_date || todayISO())}">`)}
      ${field(`${t('f_product')} *`, `<input id="product" list="plist" dir="auto" maxlength="120" autocomplete="off" value="${esc(tx?.product_name)}">
        <datalist id="plist">${[...hints.keys()].slice(0, 60).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`)}
      <div class="two-col">
        ${field(`${t('f_qty')} *`, `<input id="qty" inputmode="decimal" dir="ltr" autocomplete="off" value="${esc(tx ? fmtQty(tx.quantity) : '')}">`)}
        ${field(`${t('f_price')} *`, `<input id="price" inputmode="numeric" dir="ltr" autocomplete="off" value="${esc(tx ? tx.unit_price : '')}">`)}
      </div>
      <div class="total-box"><span>${esc(t('total_is'))}</span><b id="total">0</b></div>
      ${field(t('f_paid'), `<input id="paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0" value="${esc(tx && tx.initial_paid ? tx.initial_paid : '')}">`)}
      <p class="err-text" id="ferr" aria-live="polite"></p>
      <button class="btn primary big" type="submit">${esc(t('save'))}</button>
      ${editing ? `<button class="btn danger" type="button" id="del">🗑 ${esc(t('delete'))}</button>` : ''}
    </form></main>`));

  const f = document.getElementById('f');
  const $v = (k) => f.querySelector(`#${k}`);
  const err = document.getElementById('ferr');
  let priceTouched = editing;

  const refreshTotal = () => {
    const q = parseQty($v('qty').value);
    const p = parseMoney($v('price').value, { max: LIMITS.PRICE });
    document.getElementById('total').textContent = q !== null && p !== null ? fmtMoney(lineTotal(q, p)) : '0';
  };
  $v('price').addEventListener('input', () => { priceTouched = true; refreshTotal(); });
  $v('qty').addEventListener('input', refreshTotal);
  $v('product').addEventListener('input', () => {
    const last = hints.get($v('product').value.trim());
    if (last !== undefined && !priceTouched) { $v('price').value = String(last); refreshTotal(); }
  });
  refreshTotal();

  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const date = $v('date').value;
    const product = $v('product').value.trim();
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

    await guard(f.querySelector('button[type=submit]'), async () => {
      if (paid > total) {
        const yes = await confirmBox({ message: t('overpay_tx') });
        if (!yes) return;
      }
      const data = { tx_date: normDigits(date), product_name: product, quantity: qty, unit_price: price, initial_paid: paid };
      if (editing) await db.updateTransaction(txId, data);
      else await db.createTransaction(customerId, data);
      toast(t('saved'));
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
