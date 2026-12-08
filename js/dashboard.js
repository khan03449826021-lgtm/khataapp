// Pehli screen: kitne customer, kitni raqam leni hai, talash, haliya entries.
import * as db from './db.js';
import { t } from './i18n.js';
import { esc, topbar, page, loadingView, errorView, mainActions } from './ui.js';
import { fmtMoney, matchCustomer } from './util.js';
import { listHTML } from './customers.js';

export async function dashboard(ctx) {
  ctx.show(loadingView(t('app_name')));
  let customers, recent;
  try {
    [customers, recent] = await Promise.all([db.listCustomers(), db.recentEntries(8)]);
  } catch (e) { ctx.show(errorView(e, '#/')); return; }

  // Total receivable = sirf woh balances jo leni hain (advance wale shamil nahi)
  const receivable = customers.reduce((a, c) => a + (c.balance > 0 ? c.balance : 0), 0);
  const names = new Map(customers.map((c) => [c.id, c.name]));

  const recentHTML = recent.length
    ? recent.map((r) => `<a class="item" href="#/customer/${esc(r.customer_id)}">
        <div class="item-main"><div class="item-name" dir="auto">${esc(names.get(r.customer_id) || '')}</div>
        <div class="item-sub" dir="auto">${esc(r.kind === 'tx' ? `${t('purchase_word')}: ${r.label}` : t('payment_word'))}</div></div>
        <div class="item-amt"><span class="bal ${r.kind === 'tx' ? 'due' : 'clear'}">${fmtMoney(r.amount)}</span></div></a>`).join('')
    : `<p class="muted center-text">${esc(t('no_recent'))}</p>`;

  ctx.show(page(`${topbar(t('app_name'), null, mainActions())}<main class="screen">
    <div class="stats">
      <div class="card stat"><div class="stat-label">${esc(t('customers_count'))}</div><div class="stat-value">${customers.length}</div></div>
      <div class="card stat"><div class="stat-label">${esc(t('total_receivable'))}</div><div class="stat-value due">${fmtMoney(receivable)}</div></div>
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
