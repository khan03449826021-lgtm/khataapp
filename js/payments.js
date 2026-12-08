// Paisay wasool karna, jama ki history, jama tabdeel/mitana.
import * as db from './db.js';
import { t } from './i18n.js';
import { esc, topbar, page, field, loadingView, errorView, notFoundView, balanceHTML, toast, guard, confirmBox } from './ui.js';
import { fmtMoney, fmtDate, todayISO, parseMoney, normDigits } from './util.js';

// ---------- Rakam wasool / jama tabdeel (ek hi form) ----------
export async function paymentForm(ctx, { customerId, payId }) {
  ctx.show(loadingView(t('receive_title')));
  let pay = null, c;
  try {
    if (payId) {
      pay = await db.getPayment(payId);
      if (!pay) { ctx.show(notFoundView()); return; }
      customerId = pay.customer_id;
    }
    c = await db.getCustomer(customerId);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const editing = !!pay;
  const back = editing ? `#/customer/${customerId}/payments` : `#/customer/${customerId}`;
  // Tabdeel karte waqt apni purani raqam wapas hata kar "baqi" dikhana
  const remainingNow = editing ? c.balance + pay.amount : c.balance;

  ctx.show(page(`${topbar(editing ? t('edit_pay_title') : t('receive_title'), back)}<main class="screen">
    <p class="who" dir="auto">${esc(c.name)}</p>
    <div class="card cur-remain"><span>${esc(t('current_remaining'))}</span>${balanceHTML(c.balance)}</div>
    <form id="f" class="card form" novalidate>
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
    if (amount === null) return void (err.textContent = t('err_amount'));
    if (!date) return void (err.textContent = t('err_date'));

    await guard(f.querySelector('button[type=submit]'), async () => {
      if (amount > remainingNow) {
        const yes = await confirmBox({ message: t('overpay_pay') });
        if (!yes) return;
      }
      const data = { amount, pay_date: normDigits(date), note };
      if (editing) await db.updatePayment(payId, data);
      else await db.createPayment(customerId, data);
      toast(t('saved'));
      location.replace(editing ? back : `#/customer/${customerId}`);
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
  let c, pays, initials;
  try {
    [c, pays, initials] = await Promise.all([db.getCustomer(customerId), db.listPayments(customerId), db.initialPaidList(customerId)]);
  } catch (e) { ctx.show(errorView(e)); return; }
  if (!c) { ctx.show(notFoundView()); return; }

  const items = [
    ...pays.map((p) => ({ href: `#/payment/${p.id}`, date: p.pay_date, created: p.created_at, amount: p.amount, label: p.note || '' })),
    ...initials.map((x) => ({ href: `#/tx/${x.id}`, date: x.tx_date, created: x.created_at, amount: x.initial_paid, label: `${t('at_purchase')}: ${x.product_name}` })),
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
