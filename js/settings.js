// Settings: zaban, PIN, lock, logout, backup (export), hifazat ki jaanch.
import * as db from './db.js';
import * as api from './api.js';
import * as lock from './lock.js';
import { t, getLang } from './i18n.js';
import { esc, topbar, page, toast, guard, confirmBox, bus } from './ui.js';
import { toCSV, todayISO } from './util.js';
import { showSetPin } from './auth.js';
import { statementData, statementPdf, statementXlsx, summaryTable, summaryXlsx } from './statement.js';
import { safeFileName } from './billimage.js';
import { markBackup } from './backupnote.js';


function summaryCSV(d) {
  const { head, data } = summaryTable(d);
  return toCSV([head, ...data]); // toCSV already adds the UTF-8 BOM
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast(t('export_done'));
}

// mode: 'download' ya 'share' (share = phone ka share menu, wahan se Drive / WhatsApp)
async function deliverBlob(blob, name, mode) {
  if (mode === 'share' && typeof navigator.canShare === 'function') {
    let file = new File([blob], name, { type: blob.type });
    // Kuch browser .json share nahi karte: tab text file banakar bhejte hain
    if (!navigator.canShare({ files: [file] }) && /\.json$/.test(name)) file = new File([blob], `${name}.txt`, { type: 'text/plain' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: file.name }); toast(t('export_done')); return true; } catch (e) {
        if (e?.name === 'AbortError') return false;
      }
    }
  }
  saveBlob(blob, name);
  return true;
}

async function deliver(kind, mode) {
  const stamp = todayISO();
  const lang = getLang();
  if (kind === 'stmt-pdf' || kind === 'stmt-xlsx') {
    const id = document.getElementById('stcust')?.value;
    if (!id) return;
    toast(t('stmt_making'));
    const m = await statementData(id);
    const base = `${safeFileName(m.customer.name)}-khata-${stamp}`;
    if (kind === 'stmt-pdf') await deliverBlob(await statementPdf(m, lang), `${base}.pdf`, mode);
    else await deliverBlob(statementXlsx(m, lang), `${base}.xlsx`, mode);
    return;
  }
  toast(t('exporting'));
  const d = await db.exportAll();
  if (kind === 'summary-xlsx') return deliverBlob(summaryXlsx(d, lang), `khata-khulasa-${stamp}.xlsx`, mode);
  if (kind === 'summary') return deliverBlob(new Blob([summaryCSV(d)], { type: 'text/csv;charset=utf-8' }), `khata-khulasa-${stamp}.csv`, mode);
  const json = JSON.stringify({ exported_at: new Date().toISOString(), ...d }, null, 2);
  const done = await deliverBlob(new Blob([json], { type: 'application/json' }), `khata-backup-${stamp}.json`, mode);
  if (done) markBackup();
}

export async function settings(ctx) {
  const canShare = typeof navigator.canShare === 'function';
  const btn = (kind, mode, label, cls = 'primary') => `<button class="btn small ${cls}" data-export="${kind}" data-mode="${mode}">${label}</button>`;
  const shareBtn = (kind) => (canShare ? btn(kind, 'share', `📤 ${esc(t('share'))}`, 'secondary') : '');
  const exportRow = (label, buttons, extra = '') => `<div class="export-row"><span>${esc(label)}</span>${extra}<div class="export-btns">${buttons}</div></div>`;

  ctx.show(page(`${topbar(t('settings'), '#/')}<main class="screen">
    <section class="card"><h2>${esc(t('language'))}</h2>
      <button class="btn secondary" data-act="lang">${esc(t('lang_toggle'))}</button></section>
    <section class="card"><h2>${esc(t('export_title'))}</h2>
      <p class="muted">${esc(t('export_hint'))}</p>
      ${exportRow(t('export_ledger'),
        `${btn('stmt-pdf', 'download', `⬇ ${esc(t('stmt_pdf'))}`)}${btn('stmt-xlsx', 'download', `⬇ ${esc(t('stmt_excel'))}`)}${shareBtn('stmt-pdf')}`,
        `<p class="muted small">${esc(t('stmt_hint'))}</p><select id="stcust" aria-label="${esc(t('stmt_pick'))}" disabled><option>${esc(t('stmt_loading'))}</option></select>`)}
      ${exportRow(t('export_summary'), `${btn('summary-xlsx', 'download', `⬇ ${esc(t('stmt_excel'))}`)}${btn('summary', 'download', '⬇ CSV', 'secondary')}`)}
      ${exportRow(t('export_json'), `${btn('json', 'download', `⬇ ${esc(t('download'))}`)}${shareBtn('json')}`, `<p class="muted small">${esc(t('drive_hint'))}</p>`)}</section>
    <section class="card"><h2>🔒 ${esc(t('security_check'))}</h2>
      <button class="btn secondary" id="seccheck">${esc(t('security_check_btn'))}</button>
      <p id="secout" class="sec-out" aria-live="polite"></p></section>
    <section class="card">
      <button class="btn secondary" id="chpin">🔢 ${esc(t('change_pin'))}</button>
      <button class="btn secondary" data-act="lock">🔒 ${esc(t('lock_now'))}</button>
      <button class="btn danger" id="signout">↪ ${esc(t('sign_out'))}</button></section>
    <p class="muted tip">${esc(t('inactivity_tip'))}</p>
  </main>`));

  // customer ki list (khata ke liye)
  db.listCustomers().then((list) => {
    const sel = document.getElementById('stcust');
    if (!sel) return;
    if (!list.length) { sel.innerHTML = `<option value="">${esc(t('stmt_none'))}</option>`; return; }
    sel.innerHTML = list.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    sel.disabled = false;
  }).catch(() => {
    const sel = document.getElementById('stcust');
    if (sel) sel.innerHTML = `<option value="">${esc(t('stmt_none'))}</option>`;
  });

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
