// Settings: zaban, PIN, lock, logout, backup (export), hifazat ki jaanch.
import * as db from './db.js';
import * as api from './api.js';
import * as lock from './lock.js';
import { t } from './i18n.js';
import { esc, topbar, page, toast, guard, confirmBox, bus } from './ui.js';
import { toCSV, todayISO } from './util.js';
import { showSetPin } from './auth.js';

const BOM_JSON = 'application/json';

function ledgerCSV(d) {
  const cust = new Map(d.customers.map((c) => [c.id, c]));
  const rows = [[t('csv_customer'), t('phone'), t('col_date'), t('col_type'), t('bill'), t('col_product'), 'Urdu', t('col_qty'), t('col_price'), t('col_total'), t('col_paid')]];
  const lines = [];
  const billNo = new Map((d.bills || []).map((b) => [b.id, b.bill_no]));
  for (const x of d.transactions) {
    if (x.is_deleted) continue;
    const c = cust.get(x.customer_id) || {};
    lines.push({ name: c.name || '', phone: c.phone || '', date: x.tx_date, created: x.created_at,
      row: [c.name || '', c.phone || '', x.tx_date, t('csv_purchase'), billNo.get(x.bill_id) ?? '', x.product_name, x.product_name_ur || '', x.quantity, x.unit_price, x.total_amount, x.initial_paid || 0] });
  }
  for (const p of d.payments) {
    if (p.is_deleted) continue;
    const c = cust.get(p.customer_id) || {};
    lines.push({ name: c.name || '', phone: c.phone || '', date: p.pay_date, created: p.created_at,
      row: [c.name || '', c.phone || '', p.pay_date, t('csv_payment'), billNo.get(p.bill_id) ?? '', p.note || '', '', '', '', '', p.amount] });
  }
  lines.sort((a, b) => a.name.localeCompare(b.name) || a.date.localeCompare(b.date) || a.created.localeCompare(b.created));
  return toCSV([...rows, ...lines.map((l) => l.row)]);
}

function summaryCSV(d) {
  const bal = new Map(d.balances.map((b) => [b.customer_id, b]));
  const rows = [[t('csv_customer'), t('phone'), t('address'), t('total_purchase'), t('total_paid'), t('remaining')]];
  for (const c of [...d.customers].sort((a, b) => a.name.localeCompare(b.name))) {
    const b = bal.get(c.id) || {};
    rows.push([c.name, c.phone || '', c.address || '', b.total_purchases || 0, b.total_paid || 0, b.balance || 0]);
  }
  return toCSV(rows);
}

async function deliver(kind, mode) {
  toast(t('exporting'));
  const d = await db.exportAll();
  const stamp = todayISO();
  let content, name, type;
  if (kind === 'ledger') { content = ledgerCSV(d); name = `khata-hisaab-${stamp}.csv`; type = 'text/csv;charset=utf-8'; }
  else if (kind === 'summary') { content = summaryCSV(d); name = `khata-khulasa-${stamp}.csv`; type = 'text/csv;charset=utf-8'; }
  else { content = JSON.stringify({ exported_at: new Date().toISOString(), ...d }, null, 2); name = `khata-backup-${stamp}.json`; type = BOM_JSON; }
  const file = new File([content], name, { type });

  if (mode === 'share' && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); toast(t('export_done')); return; } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast(t('export_done'));
}

export async function settings(ctx) {
  const canShare = typeof navigator.canShare === 'function';
  const exportRow = (kind, label) => `<div class="export-row"><span>${esc(label)}</span>
    <div class="export-btns"><button class="btn small primary" data-export="${kind}" data-mode="download">⬇ ${esc(t('download'))}</button>
    ${canShare ? `<button class="btn small secondary" data-export="${kind}" data-mode="share">📤 ${esc(t('share'))}</button>` : ''}</div></div>`;

  ctx.show(page(`${topbar(t('settings'), '#/')}<main class="screen">
    <section class="card"><h2>${esc(t('language'))}</h2>
      <button class="btn secondary" data-act="lang">${esc(t('lang_toggle'))}</button></section>
    <section class="card"><h2>${esc(t('export_title'))}</h2>
      <p class="muted">${esc(t('export_hint'))}</p>
      ${exportRow('ledger', t('export_ledger'))}${exportRow('summary', t('export_summary'))}${exportRow('json', t('export_json'))}</section>
    <section class="card"><h2>🔒 ${esc(t('security_check'))}</h2>
      <button class="btn secondary" id="seccheck">${esc(t('security_check_btn'))}</button>
      <p id="secout" class="sec-out" aria-live="polite"></p></section>
    <section class="card">
      <button class="btn secondary" id="chpin">🔢 ${esc(t('change_pin'))}</button>
      <button class="btn secondary" data-act="lock">🔒 ${esc(t('lock_now'))}</button>
      <button class="btn danger" id="signout">↪ ${esc(t('sign_out'))}</button></section>
    <p class="muted tip">${esc(t('inactivity_tip'))}</p>
  </main>`));

  document.querySelectorAll('[data-export]').forEach((b) =>
    b.addEventListener('click', () => guard(b, () => deliver(b.dataset.export, b.dataset.mode))));

  document.getElementById('seccheck').addEventListener('click', (ev) => guard(ev.currentTarget, async () => {
    const out = document.getElementById('secout');
    out.textContent = t('loading');
    try {
      const r = await api.anonProbe();
      const safe = r.status !== 200 || r.rows === 0;
      out.textContent = safe ? t('security_ok') : t('security_bad');
      out.className = `sec-out ${safe ? 'ok' : 'bad'}`;
    } catch { out.textContent = t('security_unknown'); out.className = 'sec-out'; }
  }));

  document.getElementById('chpin').addEventListener('click', () =>
    showSetPin({ cancelHref: '#/settings', doneMsg: t('pin_changed') }));

  document.getElementById('signout').addEventListener('click', async () => {
    const yes = await confirmBox({ message: t('sign_out_q'), okText: t('sign_out'), danger: true });
    if (!yes) return;
    lock.wipe(); api.clearSession(); bus.signedOut();
  });
}
