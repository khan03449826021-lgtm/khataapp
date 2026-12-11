// Paisay wasool karna, jama ki history, jama tabdeel/mitana.
import * as db from './db.js';
import { t } from './i18n.js';
import { esc, topbar, page, field, loadingView, errorView, notFoundView, balanceHTML, toast, guard, confirmBox, billLabel } from './ui.js';
import { displayProduct } from './products.js';
import { getLang } from './i18n.js';
import { fmtMoney, fmtDate, todayISO, parseMoney, normDigits } from './util.js';

// ---------- Rakam wasool / jama tabdeel (ek hi form) ----------
export async function paymentForm(ctx, { customerId, payId, billId }) {
  ctx.show(loadingView(t('receive_title')));
  let pay = null, c, bills;
  try {
    if (payId) {
      pay = await db.getPayment(payId);
      if (!pay) { ctx.show(notFoundView()); return; }
      customerId = pay.customer_id; billId = pay.bill_id;
    }
    if (billId && !customerId) {
      const b = await db.getBill(billId);
      if (!b) { ctx.show(notFoundView()); return; }
      customerId = b.customer_id;
    }
    [c, bills] = await Promise.all([db.getCustomer(customerId), db.allBills(customerId)]);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const editing = !!pay;
  const back = editing ? `#/customer/${customerId}/payments` : `#/customer/${customerId}`;
  const home = `#/customer/${customerId}`;

  if (!bills.length) {
    ctx.show(page(`${topbar(t('receive_title'), home)}<main class="screen"><p class="who" dir="auto">${esc(c.name)}</p>
      <div class="card"><p>${esc(t('need_bill_first'))}</p><a class="btn primary" href="#/customer/${esc(customerId)}/add">➕ ${esc(t('new_bill'))}</a></div></main>`));
    return;
  }

  // Pehle se chuna hua bill: route wala, warna sab se purana jis ka baqi hai, warna sab se naya
  let selected = bills.find((b) => b.id === billId)
    || bills.find((b) => b.balance > 0)
    || bills[bills.length - 1];
  const opts = bills.map((b) => `<option value="${esc(b.id)}" ${b.id === selected.id ? 'selected' : ''}>${esc(billLabel(b))} · ${fmtDate(b.bill_date)} · ${esc(t('bill_unpaid'))}: ${fmtMoney(b.balance)}</option>`).join('');

  ctx.show(page(`${topbar(editing ? t('edit_pay_title') : t('receive_title'), back)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}</p>
    <div class="card cur-remain"><span>${esc(t('current_remaining'))}</span>${balanceHTML(c.balance)}</div>
    <form id="f" class="card form" novalidate>
      ${field(t('choose_bill'), `<select id="bill">${opts}</select>`)}
      ${field(`${t('f_amount')} *`, `<input id="amount" inputmode="numeric" dir="ltr" autocomplete="off" value="${esc(pay?.amount ?? '')}">`)}
      ${field(t('f_date'), `<input id="date" type="date" value="${esc(pay?.pay_date || todayISO())}">`)}
      ${field(t('f_note'), `<input id="note" dir="auto" maxlength="200" autocomplete="off" value="${esc(pay?.note)}">`)}
      <p class="err-text" id="ferr" aria-live="polite"></p>
      <button class="btn primary big" type="submit">${esc(t('save'))}</button>
      ${editing ? `<button class="btn danger" type="button" id="del">🗑 ${esc(t('delete'))}</button>` : ''}
    </form></main>`));

  const f = document.getElementById('f');
  const err = document.getElementById('ferr');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const amount = parseMoney(f.querySelector('#amount').value);
    const date = f.querySelector('#date').value;
    const note = f.querySelector('#note').value;
    const chosen = bills.find((b) => b.id === f.querySelector('#bill').value);
    if (!chosen) return void (err.textContent = t('err_server'));
    if (amount === null) return void (err.textContent = t('err_amount'));
    if (!date) return void (err.textContent = t('err_date'));
    // Tabdeel karte waqt usi bill ki apni purani raqam wapas hata kar "baqi" dekhna
    const remaining = chosen.balance + (editing && pay.bill_id === chosen.id ? pay.amount : 0);

    await guard(f.querySelector('button[type=submit]'), async () => {
      if (amount > remaining) {
        const yes = await confirmBox({ message: t('overpay_pay') });
        if (!yes) return;
      }
      const data = { amount, pay_date: normDigits(date), note, bill_id: chosen.id };
      if (editing) await db.updatePayment(payId, data);
      else await db.createPayment(customerId, chosen.id, data);
      toast(t('saved'));
      location.replace(editing ? back : home);
    });
  });

  document.getElementById('del')?.addEventListener('click', async (ev) => {
    const yes = await confirmBox({ message: t('delete_pay_q'), okText: t('yes_delete'), danger: true });
    if (!yes) return;
    await guard(ev.currentTarget, async () => {
      await db.deletePayment(payId);
      toast(t('deleted'));
      location.replace(back);
    });
  });
}

// ---------- Jama ki history ----------
export async function paymentHistory(ctx, customerId) {
  ctx.show(loadingView(t('payments_title')));
  let c, pays, initials, bnum;
  try {
    let billsList;
    [c, pays, initials, billsList] = await Promise.all([db.getCustomer(customerId), db.listPayments(customerId), db.initialPaidList(customerId), db.allBills(customerId)]);
    bnum = new Map(billsList.map((b) => [b.id, b.bill_no]));
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const items = [
    ...pays.map((p) => ({ href: `#/payment/${p.id}`, date: p.pay_date, created: p.created_at, amount: p.amount, label: [bnum.get(p.bill_id) ? `${t('bill')} ${bnum.get(p.bill_id)}` : '', p.note || ''].filter(Boolean).join(' · ') })),
    ...initials.map((x) => ({ href: `#/tx/${x.id}`, date: x.tx_date, created: x.created_at, amount: x.initial_paid, label: `${t('at_purchase')}: ${displayProduct(x, getLang())}${bnum.get(x.bill_id) ? ` · ${t('bill')} ${bnum.get(x.bill_id)}` : ''}` })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));

  const rows = items.length
    ? items.map((i) => `<a class="item" href="${esc(i.href)}">
        <div class="item-main"><div class="item-name" dir="ltr">${fmtDate(i.date)}</div>
        <div class="item-sub" dir="auto">${esc(i.label)}</div></div>
        <div class="item-amt"><span class="bal clear">${fmtMoney(i.amount)}</span></div></a>`).join('')
    : `<p class="muted center-text">${esc(t('no_payments'))}</p>`;

  ctx.show(page(`${topbar(t('payments_title'), `#/customer/${customerId}`)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}</p>
    <div class="summary two">
      <div class="sum-box"><span>${esc(t('total_paid'))}</span><b>${fmtMoney(c.total_paid)}</b></div>
      <div class="sum-box remain ${c.balance > 0 ? 'due' : c.balance < 0 ? 'adv' : 'clear'}"><span>${esc(c.balance < 0 ? t('advance') : t('remaining'))}</span><b>${fmtMoney(Math.abs(c.balance))}</b></div>
    </div>
    <a class="btn secondary big" href="#/customer/${esc(customerId)}/pay">💵 ${esc(t('receive_payment'))}</a>
    <div class="list">${rows}</div></main>`));
}
