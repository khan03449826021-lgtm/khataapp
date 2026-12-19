// Pehli screen: 4 cards (gahak, kul farokht, kul wasool, baqi raqam), talash, haliya gahak.
import * as db from './db.js';
import { t } from './i18n.js';
import { esc, topbar, page, loadingView, errorView, mainActions, balanceHTML } from './ui.js';
import { fmtMoney, matchCustomer, dashboardTotals, lastActivityPerCustomer, fmtLocalDate } from './util.js';
import { listHTML } from './customers.js';
import { markFirstUse, backupDue } from './backupnote.js';

export async function dashboard(ctx) {
  ctx.show(loadingView(t('app_name')));
  let customers, activity;
  try {
    [customers, activity] = await Promise.all([db.listCustomers(), db.recentActivity(100)]);
  } catch (e) { ctx.show(errorView(e, '#/')); return; }

  markFirstUse();
  const due = backupDue();
  const totals = dashboardTotals(customers);
  const byId = new Map(customers.map((c) => [c.id, c]));
  // Har customer sirf ek baar (uski sab se nayi entry ke hisaab se), 8 tak
  const recent = lastActivityPerCustomer(activity, 8, new Set(byId.keys()));

  const recentHTML = recent.length
    ? recent.map((r) => {
      const c = byId.get(r.customer_id);
      return `<a class="item" href="#/customer/${esc(c.id)}">
        <div class="item-main"><div class="item-name" dir="auto">${esc(c.name)}</div>
        <div class="item-sub">${esc(t('last_entry'))}: <span dir="ltr">${esc(fmtLocalDate(r.created_at))}</span></div></div>
        <div class="item-amt">${balanceHTML(c.balance)}</div></a>`;
    }).join('')
    : `<p class="muted center-text">${esc(t('no_recent'))}</p>`;

  // 9 se zyada nishan wale bade number ke liye font thora chhota (taake do line mein na tootay)
  const card = (label, value, cls = '') =>
    `<div class="card stat"><div class="stat-label">${esc(label)}</div><div class="stat-value ${cls}${String(value).length > 9 ? ' long' : ''}">${value}</div></div>`;

  ctx.show(page(`${topbar(t('app_name'), null, mainActions())}<main class="screen">
    ${due ? `<a class="card backup-note" href="#/settings" id="backupnote">⚠️ ${esc(due.never ? t('backup_never', { n: due.days }) : t('backup_due', { n: due.days }))} <b>${esc(t('backup_now'))} ›</b></a>` : ''}
    <div class="stats">
      ${card(t('customers_count'), totals.count)}
      ${card(t('total_sale'), fmtMoney(totals.sale))}
      ${card(t('total_received'), fmtMoney(totals.received), 'ok')}
      ${card(t('unpaid_balance'), fmtMoney(totals.unpaid), 'due')}
    </div>
    <div class="actions two">
      <a class="btn primary big" href="#/customer/new">➕ ${esc(t('new_customer'))}</a>
      <a class="btn secondary big" href="#/customers">📒 ${esc(t('all_customers'))}</a>
    </div>
    <input id="q" type="search" class="search" placeholder="🔍 ${esc(t('search_ph'))}" autocomplete="off" dir="auto">
    <div id="results" class="list" hidden></div>
    <section id="recent"><h2>${esc(t('recent'))}</h2><div class="list">${recentHTML}</div></section>
  </main>`));

  const q = document.getElementById('q');
  const results = document.getElementById('results');
  const recentBox = document.getElementById('recent');
  q.addEventListener('input', () => {
    const text = q.value.trim();
    if (!text) { results.hidden = true; recentBox.hidden = false; return; }
    const rows = customers.filter((c) => matchCustomer(c, text)).slice(0, 30);
    results.innerHTML = listHTML(rows, customers.length ? t('no_results') : t('no_customers'));
    results.hidden = false; recentBox.hidden = true;
  });
}
