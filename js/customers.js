// Customers ki list aur naya/purana customer likhna.
import * as db from './db.js';
import { t } from './i18n.js';
import { esc, topbar, page, field, loadingView, errorView, notFoundView, balanceHTML, toast, guard, confirmBox } from './ui.js';
import { matchCustomer, parseMoney, LIMITS, todayISO } from './util.js';

export function customerItem(c) {
  return `<a class="item" href="#/customer/${esc(c.id)}">
    <div class="item-main"><div class="item-name" dir="auto">${esc(c.name)}</div>
    <div class="item-sub" dir="ltr">${esc(c.phone || '')}</div></div>
    <div class="item-amt">${balanceHTML(c.balance)}</div></a>`;
}

export function listHTML(items, emptyText) {
  return items.length ? items.map(customerItem).join('') : `<p class="muted center-text">${esc(emptyText)}</p>`;
}

// ---------- Customer List ----------
export async function customerList(ctx) {
  ctx.show(loadingView(t('customers')));
  let customers;
  try { customers = await db.listCustomers(); } catch (e) { ctx.show(errorView(e)); return; }

  ctx.show(page(`${topbar(t('customers'), '#/')}<main class="screen">
    <div class="actions two">
      <a class="btn primary big" href="#/customer/new">➕ ${esc(t('new_customer'))}</a>
      <a class="btn mic big" href="#/voice" aria-label="${esc(t('voice_btn'))}">🎤</a>
    </div>
    <input id="q" type="search" class="search" placeholder="🔍 ${esc(t('search_ph'))}" autocomplete="off" dir="auto">
    <select id="sort" class="sort" aria-label="sort">
      <option value="balance">${esc(t('sort_balance'))}</option>
      <option value="name">${esc(t('sort_name'))}</option>
    </select>
    <div id="list" class="list"></div></main>`));

  const q = document.getElementById('q');
  const sort = document.getElementById('sort');
  const list = document.getElementById('list');
  const draw = () => {
    const rows = customers.filter((c) => matchCustomer(c, q.value));
    if (sort.value === 'balance') rows.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    list.innerHTML = listHTML(rows, customers.length ? t('no_results') : t('no_customers'));
  };
  q.addEventListener('input', draw);
  sort.addEventListener('change', draw);
  draw();
}

// ---------- Add / Edit Customer ----------
export async function customerForm(ctx, id) {
  let c = null;
  if (id) {
    ctx.show(loadingView(t('edit_customer')));
    try { c = await db.getCustomer(id); } catch (e) { ctx.show(errorView(e)); return; }
    if (!c) { ctx.show(notFoundView()); return; }
  }
  const editing = !!c;
  const back = editing ? `#/customer/${id}` : '#/customers';

  ctx.show(page(`${topbar(editing ? t('edit_customer') : t('new_customer'), back)}<main class="screen">
    <form id="f" class="card form" novalidate>
      ${field(`${t('name')} *`, `<input id="name" dir="auto" maxlength="100" autocomplete="off" value="${esc(c?.name)}">`)}
      ${field(t('phone'), `<input id="phone" type="tel" inputmode="tel" dir="ltr" maxlength="30" autocomplete="off" value="${esc(c?.phone)}">`)}
      ${field(t('address'), `<input id="address" dir="auto" maxlength="200" autocomplete="off" value="${esc(c?.address)}">`)}
      ${field(t('notes'), `<textarea id="notes" dir="auto" rows="2" maxlength="500">${esc(c?.notes)}</textarea>`)}
      ${editing ? '' : field(t('opening_balance'), '<input id="opening" inputmode="numeric" dir="ltr" placeholder="0" autocomplete="off">', t('opening_hint'))}
      <p class="err-text" id="ferr" aria-live="polite"></p>
      <button class="btn primary big" type="submit">${esc(t('save'))}</button>
    </form></main>`));

  const f = document.getElementById('f');
  const err = document.getElementById('ferr');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const val = (k) => f.querySelector(`#${k}`)?.value ?? '';
    const name = val('name').trim();
    if (!name) { err.textContent = t('name_required'); return; }
    let opening = 0;
    if (!editing && val('opening').trim() !== '') {
      opening = parseMoney(val('opening'), { max: LIMITS.PRICE, allowZero: true });
      if (opening === null) { err.textContent = t('err_opening'); return; }
    }
    const data = { name, phone: val('phone'), address: val('address'), notes: val('notes') };
    const btn = f.querySelector('button[type=submit]');

    await guard(btn, async () => {
      if (editing) {
        await db.updateCustomer(id, data);
        toast(t('saved'));
        location.replace(`#/customer/${id}`);
        return;
      }
      const existing = await db.listCustomers();
      if (existing.some((x) => x.name.trim().toLowerCase() === name.toLowerCase())) {
        const yes = await confirmBox({ message: t('dup_name'), okText: t('create_anyway') });
        if (!yes) return;
      }
      const created = await db.createCustomer(data);
      if (opening > 0) {
        try {
          const bill = await db.createBill(created.id, { bill_date: todayISO(), note: null });
          await db.createTransaction(created.id, bill.id, {
            tx_date: todayISO(), product_name: 'Opening balance', product_name_ur: 'پچھلا حساب', quantity: 1, unit_price: opening, initial_paid: 0,
          });
        } catch {
          toast(t('opening_failed'), 'err');
          location.replace(`#/customer/${created.id}`);
          return;
        }
      }
      toast(t('saved'));
      location.replace(`#/customer/${created.id}`);
    });
  });
}
