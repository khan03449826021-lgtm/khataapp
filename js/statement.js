// Customer ka poora khata (shuru se ab tak): PDF aur Excel. Sirf Settings se istemal hota hai.
import * as db from './db.js';
import { fetchAll } from './api.js';
import { t } from './i18n.js';
import { fmtMoney, fmtDate, fmtQty, fmtLocalDate, todayISO } from './util.js';
import { unitLabel } from './units.js';
import { displayProduct } from './products.js';
import { buildPdf } from './pdf.js';
import { buildXlsx } from './xlsx.js';

// ---------- Data ----------
export async function statementData(customerId) {
  const [customer, bills, pays, lines] = await Promise.all([
    db.getCustomer(customerId),
    db.allBills(customerId),
    db.listPayments(customerId),
    fetchAll('transactions', { select: '*', customer_id: `eq.${customerId}`, is_deleted: 'eq.false', order: 'tx_date.asc,created_at.asc,id.asc' }),
  ]);
  if (!customer) throw new Error('customer not found');
  const items = bills.map((b) => ({
    bill: b,
    lines: lines.filter((l) => l.bill_id === b.id),
    pays: pays.filter((p) => p.bill_id === b.id).sort((a, z) => a.pay_date.localeCompare(z.pay_date) || a.created_at.localeCompare(z.created_at)),
  }));
  return {
    customer, items,
    totals: {
      bills: items.length,
      paidBills: items.filter((i) => i.lines.length && i.bill.balance <= 0).length,
      unpaidBills: items.filter((i) => i.bill.balance > 0).length,
      purchases: customer.total_purchases, paid: customer.total_paid, balance: customer.balance,
    },
  };
}

const sinceText = (c) => (c.created_at ? fmtLocalDate(c.created_at) : '');
const stateWord = (i) => (!i.lines.length ? t('stmt_st_empty') : i.bill.balance > 0 ? t('stmt_st_unpaid') : i.bill.balance < 0 ? t('advance') : t('stmt_st_paid'));

// ---------- PDF (tasveer se bana, A4) ----------
const C = { green: '#0b7a4b', dark: '#085c39', soft: '#e3efe7', line: '#d3ddd6', text: '#14201a', muted: '#5a6a61', red: '#c62828', blue: '#1565c0', redBg: '#fdeeee', blueBg: '#e8f0fb', pale: '#f8fbf9' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", Tahoma, sans-serif';
const PW = 794, PH = 1123, M = 36, SCALE = 2, INNER = PW - M * 2;
const CW = { date: 92, prod: 380, qty: 64, rate: 86, total: 100 };
const ORDER = ['date', 'prod', 'qty', 'rate', 'total'];

export async function statementPdf(m, lang) {
  const rtl = lang === 'ur';
  const font = (px, w = 400) => `${w} ${px}px ${FONT}`;
  const meas = document.createElement('canvas').getContext('2d');
  const pos = {}; { let x = 0; for (const k of ORDER) { pos[k] = rtl ? INNER - x - CW[k] : x; x += CW[k]; } }

  const wrap = (txt, maxW, f) => {
    meas.font = f; meas.direction = rtl ? 'rtl' : 'ltr';
    const out = []; let cur = '';
    for (const w of String(txt).split(/\s+/)) {
      const test = cur ? `${cur} ${w}` : w;
      if (meas.measureText(test).width <= maxW || !cur) cur = test; else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out;
  };
  const rect = (g, x, y, w, h, fill, stroke, r = 10, lw = 1.2) => {
    g.beginPath(); g.roundRect(x, y, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  // column ke andar text: 'center' ya 'start'
  const col = (g, s, k, y, f, color, align = 'center') => {
    g.font = f; g.fillStyle = color;
    if (align === 'center') { g.textAlign = 'center'; g.fillText(s, M + pos[k] + CW[k] / 2, y); }
    else if (rtl) { g.textAlign = 'right'; g.fillText(s, M + pos[k] + CW[k] - 8, y); }
    else { g.textAlign = 'left'; g.fillText(s, M + pos[k] + 8, y); }
  };
  const edge = (g, s, y, f, color) => { // poori chaudai ki shuru wali taraf
    g.font = f; g.fillStyle = color; g.textAlign = rtl ? 'right' : 'left'; g.fillText(s, rtl ? PW - M - 14 : M + 14, y);
  };
  const stateOf = (n) => (n > 0 ? { c: C.red, bg: C.redBg } : n < 0 ? { c: C.blue, bg: C.blueBg } : { c: C.green, bg: C.soft });

  // 3 boxon ki qatar
  const boxRow = (g, y, h, boxes) => {
    const gap = 10, bw = (INNER - gap * 2) / 3;
    boxes.forEach((b, i) => {
      const x = M + (rtl ? 2 - i : i) * (bw + gap);
      rect(g, x, y, bw, h, b.bg || '#fff', b.b || C.line, 12, b.bold ? 2.5 : 1.2);
      g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(13, 700); g.fillText(b.label, x + bw / 2, y + h * 0.32);
      g.fillStyle = b.c || C.text; g.font = font(b.bold ? 23 : 20, 800); g.fillText(b.val, x + bw / 2, y + h * 0.7);
    });
  };

  const c = m.customer, T = m.totals;
  const colHead = (g, y) => {
    rect(g, M, y, INNER, 30, C.soft, null, 8);
    const heads = { date: t('col_date'), prod: t('col_product'), qty: t('col_qty'), rate: t('col_price'), total: t('col_total') };
    for (const k of ORDER) col(g, heads[k], k, y + 15, font(13, 800), C.dark, k === 'prod' ? 'start' : 'center');
  };
  const contHead = (label) => ({ h: 58, draw(g, y) { edge(g, label, y + 14, font(14, 800), C.dark); colHead(g, y + 26); } });

  const rowItem = (l, head) => {
    const name = wrap(displayProduct(l, lang), CW.prod - 16, font(15, 600));
    const sub = l.initial_paid > 0 ? `${t('col_paid')}: ${fmtMoney(l.initial_paid)}` : '';
    const inner = name.length * 20 + (sub ? 18 : 0);
    const h = Math.max(l.unit ? 48 : 38, inner + 16);
    return { h, head, draw(g, y) {
      const mid = y + h / 2;
      col(g, fmtDate(l.tx_date), 'date', mid, font(13), C.muted);
      const top = y + (h - inner) / 2 + 10;
      name.forEach((n, j) => col(g, n, 'prod', top + j * 20, font(15, 600), C.text, 'start'));
      if (sub) col(g, sub, 'prod', top + name.length * 20 + 3, font(12, 700), C.dark, 'start');
      const ul = unitLabel(l.unit, lang);
      col(g, fmtQty(l.quantity), 'qty', ul ? mid - 7 : mid, font(15), C.text);
      if (ul) col(g, ul, 'qty', mid + 10, font(11, 700), C.dark);
      col(g, fmtMoney(l.unit_price), 'rate', mid, font(15), C.text);
      col(g, fmtMoney(l.total_amount), 'total', mid, font(15, 800), C.text);
      g.fillStyle = C.line; g.fillRect(M, y + h - 1, INNER, 1);
    } };
  };
  const payRow = (p) => {
    const note = wrap(p.note || '—', CW.prod + CW.qty + CW.rate - 16, font(14));
    const h = Math.max(32, note.length * 20 + 12);
    return { h, draw(g, y) {
      const mid = y + h / 2;
      col(g, fmtDate(p.pay_date), 'date', mid, font(13), C.muted);
      g.font = font(14); g.fillStyle = C.text; g.textAlign = rtl ? 'right' : 'left';
      const x0 = rtl ? M + pos.prod + CW.prod - 8 : M + pos.prod + 8;
      const top = y + (h - note.length * 20) / 2 + 10;
      note.forEach((n, j) => g.fillText(n, x0, top + j * 20));
      col(g, fmtMoney(p.amount), 'total', mid, font(15, 800), C.green);
      g.fillStyle = C.line; g.fillRect(M, y + h - 1, INNER, 1);
    } };
  };

  // ----- saari cheezein (items) -----
  const items = [];
  const contact = [c.phone, c.address].filter(Boolean).join('   ·   ');
  const dateLine = [sinceText(c) && `${t('stmt_since')}: ${sinceText(c)}`, `${t('stmt_generated')}: ${fmtDate(todayISO())}`].join('   ·   ');
  const nameLines = wrap(c.name, INNER - 40, font(30, 800));
  const titleH = 24 + 24 + nameLines.length * 38 + (contact ? 26 : 0) + 26 + 16;
  items.push({ h: titleH + 14, draw(g, y) {
    rect(g, M, y, INNER, titleH, C.green, null, 14);
    let yy = y + 30;
    edge(g, t('stmt_heading'), yy, font(15, 700), '#d6efe0'); yy += 30;
    for (const n of nameLines) { edge(g, n, yy, font(30, 800), '#fff'); yy += 38; }
    yy -= 6;
    if (contact) { edge(g, contact, yy + 10, font(15, 600), '#e9f7ef'); yy += 26; }
    edge(g, dateLine, yy + 10, font(14), '#d6efe0');
  } });
  items.push({ h: 134 + 16, draw(g, y) {
    boxRow(g, y, 62, [
      { label: t('stmt_bills_total'), val: String(T.bills) },
      { label: t('stmt_bills_paid'), val: String(T.paidBills), c: C.green },
      { label: t('stmt_bills_unpaid'), val: String(T.unpaidBills), c: T.unpaidBills ? C.red : C.text },
    ]);
    const st = stateOf(T.balance);
    boxRow(g, y + 72, 62, [
      { label: t('total_purchase'), val: fmtMoney(T.purchases) },
      { label: t('total_paid'), val: fmtMoney(T.paid) },
      { label: T.balance < 0 ? t('advance') : t('remaining'), val: fmtMoney(Math.abs(T.balance)), c: st.c, bg: st.bg, b: st.c, bold: true },
    ]);
  } });
  items.push({ h: 36, draw(g, y) { edge(g, t('stmt_detail'), y + 18, font(18, 800), C.dark); g.fillStyle = C.green; g.fillRect(M, y + 30, INNER, 2); } });

  if (!m.items.length) items.push({ h: 50, draw(g, y) { g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(16); g.fillText(t('no_bills'), PW / 2, y + 25); } });

  for (const it of m.items) {
    const b = it.bill;
    const label = `${t('bill')} ${b.bill_no}  ·  ${fmtDate(b.bill_date)}`;
    const cont = contHead(`${t('bill')} ${b.bill_no} ${t('stmt_cont')}`);
    const noteLines = b.note ? wrap(b.note, INNER - 28, font(14)) : [];
    const bandH = 40 + noteLines.length * 20;
    const first = it.lines.length ? rowItem(it.lines[0], cont)
      : { h: 40, draw(g, y) { g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(14); g.fillText(t('no_products'), PW / 2, y + 20); } };
    const sc = stateOf(b.balance);
    items.push({ h: bandH + 30 + first.h, draw(g, y) {
      rect(g, M, y, INNER, bandH, C.soft, C.line, 10);
      edge(g, label, y + 21, font(17, 800), C.dark);
      noteLines.forEach((n, j) => edge(g, n, y + 41 + j * 20, font(14), C.text));
      const word = stateWord(it);
      g.font = font(13, 800); const tw = g.measureText(word).width + 24;
      const bx = rtl ? M + 12 : M + INNER - 12 - tw;
      rect(g, bx, y + 9, tw, 24, it.lines.length ? sc.c : C.muted, null, 12);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(word, bx + tw / 2, y + 22);
      colHead(g, y + bandH);
      first.draw(g, y + bandH + 30);
    } });
    for (const l of it.lines.slice(1)) items.push(rowItem(l, cont));
    items.push({ h: 64, draw(g, y) {
      boxRow(g, y + 6, 54, [
        { label: t('bill_total_price'), val: fmtMoney(b.total_price) },
        { label: t('bill_total_paid'), val: fmtMoney(b.total_paid) },
        { label: b.balance < 0 ? t('advance') : t('bill_unpaid'), val: fmtMoney(Math.abs(b.balance)), c: sc.c, bg: sc.bg, b: sc.c },
      ]);
    } });
    if (it.pays.length) {
      const pr = it.pays.map(payRow);
      items.push({ h: 28 + pr[0].h, draw(g, y) { edge(g, `${t('stmt_payments')}  (${t('bill')} ${b.bill_no})`, y + 14, font(14, 800), C.dark); pr[0].draw(g, y + 28); } });
      for (const r of pr.slice(1)) items.push(r);
    }
    items.push({ h: 22, draw() {} });
  }

  const st = stateOf(T.balance);
  items.push({ h: 84, draw(g, y) {
    edge(g, t('stmt_total_all'), y + 12, font(15, 800), C.dark);
    boxRow(g, y + 22, 58, [
      { label: t('total_purchase'), val: fmtMoney(T.purchases) },
      { label: t('total_paid'), val: fmtMoney(T.paid) },
      { label: T.balance < 0 ? t('advance') : t('remaining'), val: fmtMoney(Math.abs(T.balance)), c: st.c, bg: st.bg, b: st.c, bold: true },
    ]);
  } });

  // ----- safhon mein taqseem -----
  const FOOT = 34, topOf = (p) => (p === 0 ? M : M + 30);
  const pages = [[]]; let used = 0;
  const limit = (p) => PH - M - FOOT - topOf(p);
  const newPage = () => { pages.push([]); used = 0; };
  for (const it of items) {
    if (used + it.h > limit(pages.length - 1) && pages[pages.length - 1].length) newPage();
    const cur = pages[pages.length - 1];
    if (!cur.length && it.head && pages.length > 1) { cur.push(it.head); used += it.head.h; }
    cur.push(it); used += it.h;
  }

  const jpegs = [];
  for (let p = 0; p < pages.length; p++) {
    const cv = document.createElement('canvas');
    cv.width = PW * SCALE; cv.height = PH * SCALE;
    const g = cv.getContext('2d');
    g.scale(SCALE, SCALE); g.direction = rtl ? 'rtl' : 'ltr'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH);
    if (p > 0) { edge(g, `${c.name}  ·  ${t('stmt_heading')}`, M + 8, font(13, 700), C.muted); g.fillStyle = C.line; g.fillRect(M, M + 22, INNER, 1); }
    let y = topOf(p);
    for (const it of pages[p]) { it.draw(g, y); y += it.h; }
    g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(12);
    g.fillText(t('stmt_page', { n: p + 1, m: pages.length }), PW / 2, PH - M + 4);
    const blob = await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/jpeg', 0.9));
    jpegs.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
    cv.width = 1; cv.height = 1;
  }
  return buildPdf(jpegs);
}

// ---------- Excel: ek customer ka khata ----------
export function statementXlsx(m, lang) {
  const c = m.customer, T = m.totals;
  const num = (v) => ({ v: Number(v) || 0, s: 'num' });
  const rows = [[{ v: `${t('stmt_heading')}: ${c.name}`, s: 'title' }]];
  if (c.phone) rows.push([{ v: t('phone'), s: 'bold' }, String(c.phone)]);
  if (c.address) rows.push([{ v: t('address'), s: 'bold' }, c.address]);
  if (sinceText(c)) rows.push([{ v: t('stmt_since'), s: 'bold' }, sinceText(c)]);
  rows.push([{ v: t('stmt_generated'), s: 'bold' }, fmtDate(todayISO())]);
  rows.push([]);
  rows.push([{ v: t('stmt_bills_total'), s: 'bold' }, num(T.bills)]);
  rows.push([{ v: t('stmt_bills_paid'), s: 'bold' }, num(T.paidBills)]);
  rows.push([{ v: t('stmt_bills_unpaid'), s: 'bold' }, num(T.unpaidBills)]);
  rows.push([{ v: t('total_purchase'), s: 'bold' }, { v: Number(T.purchases), s: 'boldnum' }]);
  rows.push([{ v: t('total_paid'), s: 'bold' }, { v: Number(T.paid), s: 'boldnum' }]);
  rows.push([{ v: T.balance < 0 ? t('advance') : t('remaining'), s: 'bold' }, { v: Math.abs(Number(T.balance)), s: T.balance > 0 ? 'red' : 'boldnum' }]);
  rows.push([]);
  rows.push([t('bill'), t('col_date'), t('col_type'), `${t('col_product')} / ${t('f_note')}`, t('col_qty'), t('col_price'), t('col_total'), t('col_paid'), t('bill_unpaid')].map((v) => ({ v, s: 'head' })));
  for (const it of m.items) {
    const b = it.bill;
    const band = [`${t('bill')} ${b.bill_no}`, fmtDate(b.bill_date), stateWord(it), b.note || '', '', '', '', '', ''].map((v) => ({ v: v === '' ? ' ' : v, s: 'band' }));
    rows.push(band);
    for (const l of it.lines) rows.push([b.bill_no, fmtDate(l.tx_date), t('csv_purchase'), displayProduct(l, lang), (l.unit ? { v: `${fmtQty(l.quantity)} ${unitLabel(l.unit, lang)}`, s: 'default' } : { v: Number(l.quantity), s: 'qty' }), num(l.unit_price), num(l.total_amount), l.initial_paid ? num(l.initial_paid) : null, null]);
    for (const p of it.pays) rows.push([b.bill_no, fmtDate(p.pay_date), t('csv_payment'), p.note || '', null, null, null, num(p.amount), null]);
    rows.push([{ v: b.bill_no, s: 'bold' }, null, { v: t('stmt_bill_total'), s: 'bold' }, null, null, null,
      { v: Number(b.total_price), s: 'boldnum' }, { v: Number(b.total_paid), s: 'boldnum' }, { v: Number(b.balance), s: b.balance > 0 ? 'red' : 'boldnum' }]);
    rows.push([]);
  }
  const billsRows = [[t('bill'), t('col_date'), t('f_note'), t('bill_total_price'), t('bill_total_paid'), t('bill_unpaid'), t('stmt_status')].map((v) => ({ v, s: 'head' }))];
  for (const it of m.items) {
    const b = it.bill;
    billsRows.push([b.bill_no, fmtDate(b.bill_date), b.note || '', num(b.total_price), num(b.total_paid), { v: Number(b.balance), s: b.balance > 0 ? 'red' : 'num' }, stateWord(it)]);
  }
  return buildXlsx([
    { name: t('stmt_heading'), rows, widths: [26, 12, 14, 34, 9, 11, 13, 13, 13] },
    { name: t('bill'), rows: billsRows, widths: [8, 12, 26, 16, 14, 14, 14], freezeRows: 1 },
  ], { rtl: lang === 'ur' });
}

// ---------- Sab customers ka khulasa ----------
export function summaryTable(d) {
  const bal = new Map(d.balances.map((b) => [b.customer_id, b]));
  const tx = new Map(), py = new Map();
  for (const x of d.transactions) if (!x.is_deleted) tx.set(x.bill_id, [...(tx.get(x.bill_id) || []), x]);
  for (const p of d.payments) if (!p.is_deleted) py.set(p.bill_id, [...(py.get(p.bill_id) || []), p]);
  const billCounts = new Map();
  for (const b of d.bills || []) {
    if (b.is_deleted) continue;
    const lines = tx.get(b.id) || [];
    const total = lines.reduce((a, x) => a + Number(x.total_amount), 0);
    const paid = lines.reduce((a, x) => a + Number(x.initial_paid), 0) + (py.get(b.id) || []).reduce((a, p) => a + Number(p.amount), 0);
    const e = billCounts.get(b.customer_id) || { n: 0, unpaid: 0 };
    e.n++; if (total - paid > 0) e.unpaid++;
    billCounts.set(b.customer_id, e);
  }
  const head = [t('csv_customer'), t('phone'), t('address'), t('stmt_bills_total'), t('stmt_bills_unpaid'), t('total_purchase'), t('total_paid'), t('remaining')];
  const data = [...d.customers].sort((a, z) => a.name.localeCompare(z.name)).map((c) => {
    const b = bal.get(c.id) || {}; const e = billCounts.get(c.id) || { n: 0, unpaid: 0 };
    return [c.name, c.phone || '', c.address || '', e.n, e.unpaid, Number(b.total_purchases) || 0, Number(b.total_paid) || 0, Number(b.balance) || 0];
  });
  return { head, data };
}

export function summaryXlsx(d, lang) {
  const { head, data } = summaryTable(d);
  const rows = [head.map((v) => ({ v, s: 'head' })), ...data.map((r) => r.map((v, i) => (i < 3 ? (v === '' ? null : String(v)) : { v, s: i === 7 && v > 0 ? 'red' : 'num' })))];
  return buildXlsx([{ name: t('export_summary').slice(0, 28), rows, widths: [24, 16, 24, 8, 12, 16, 14, 14], freezeRows: 1 }], { rtl: lang === 'ur' });
}
