// Bill ki tasveer (PNG) banata hai, bilkul screen jaisi shakal mein. Koi bahari library nahi.
import { t } from './i18n.js';
import { fmtMoney, fmtDate, fmtQty } from './util.js';
import { unitLabel } from './units.js';
import { displayProduct } from './products.js';

const C = { green: '#0b7a4b', dark: '#085c39', soft: '#e3efe7', line: '#d3ddd6', text: '#14201a', muted: '#5a6a61', red: '#c62828', blue: '#1565c0', redBg: '#fdeeee', blueBg: '#e8f0fb' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", Tahoma, sans-serif';
const W = 720, PAD = 24, SCALE = 2;

// customer, bill (totals ke saath), lines, lang -> PNG Blob
export async function billImage({ customer, bill, lines, lang }) {
  const rtl = lang === 'ur';
  const font = (px, w = 400) => `${w} ${px}px ${FONT}`;
  const meas = document.createElement('canvas').getContext('2d');

  // Columns: date, product, qty, rate, total (andar ki chaudai)
  const inner = W - PAD * 2;
  const cw = { date: 110, qty: 80, rate: 110, total: 130 };
  cw.prod = inner - cw.date - cw.qty - cw.rate - cw.total;
  const order = ['date', 'prod', 'qty', 'rate', 'total'];
  const pos = {};
  let x = 0;
  for (const k of order) { pos[k] = rtl ? inner - x - cw[k] : x; x += cw[k]; }

  // Lafz lapetna (width ke hisaab se)
  const wrap = (txt, maxW, f) => {
    meas.font = f; meas.direction = rtl ? 'rtl' : 'ltr';
    const words = String(txt).split(/\s+/); const out = []; let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (meas.measureText(test).width <= maxW || !cur) cur = test; else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out;
  };

  const rows = lines.map((l) => {
    const name = wrap(displayProduct(l, lang), cw.prod - 20, font(24, 600));
    const sub = l.initial_paid > 0 ? `${t('col_paid')}: ${fmtMoney(l.initial_paid)}` : '';
    const h = Math.max(l.unit ? 84 : 56, 20 + name.length * 30 + (sub ? 24 : 0));
    return { l, name, sub, h };
  });
  const note = bill.note ? wrap(bill.note, inner, font(22)) : [];

  const headH = 96 + note.length * 28;
  const tableHeadH = 48;
  const rowsH = rows.reduce((a, r) => a + r.h, 0) || 60;
  const sumH = 120;
  const H = PAD + headH + 16 + tableHeadH + rowsH + 20 + sumH + PAD + 30;

  const cv = document.createElement('canvas');
  cv.width = W * SCALE; cv.height = H * SCALE;
  const g = cv.getContext('2d');
  g.scale(SCALE, SCALE);
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textBaseline = 'middle';

  const rect = (x0, y0, w, h, fill, stroke, r = 12, lw = 1.5) => {
    g.beginPath(); g.roundRect(x0, y0, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  // text: align 'start' (shuru ki taraf), 'center'
  const txt = (s, colX, colW, y, f, color, align = 'center') => {
    g.font = f; g.fillStyle = color;
    if (align === 'center') { g.textAlign = 'center'; g.fillText(s, PAD + colX + colW / 2, y); }
    else if (rtl) { g.textAlign = 'right'; g.fillText(s, PAD + colX + colW - 10, y); }
    else { g.textAlign = 'left'; g.fillText(s, PAD + colX + 10, y); }
  };

  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);

  // Upar ka hissa
  let y = PAD;
  rect(PAD, y, inner, headH, C.green, null, 14);
  g.font = font(34, 800); g.fillStyle = '#fff'; g.textAlign = rtl ? 'right' : 'left';
  const hx = rtl ? W - PAD - 20 : PAD + 20;
  g.fillText(customer.name, hx, y + 32);
  g.font = font(26, 700); g.fillStyle = '#d6efe0';
  g.fillText(`${t('bill')} ${bill.bill_no}  ·  ${fmtDate(bill.bill_date)}`, hx, y + 68);
  note.forEach((n, i) => { g.font = font(22); g.fillStyle = '#d6efe0'; g.fillText(n, hx, y + 98 + i * 28); });
  y += headH + 16;

  // Jadwal
  rect(PAD, y, inner, tableHeadH, C.soft, null, 10);
  const heads = { date: t('col_date'), prod: t('col_product'), qty: t('col_qty'), rate: t('col_price'), total: t('col_total') };
  for (const k of order) txt(heads[k], pos[k], cw[k], y + tableHeadH / 2, font(22, 800), C.dark, k === 'prod' ? 'start' : 'center');
  y += tableHeadH;
  if (!rows.length) { g.textAlign = 'center'; g.font = font(24); g.fillStyle = C.muted; g.fillText(t('no_products'), W / 2, y + 30); }
  rows.forEach((r, i) => {
    if (i % 2 === 1) { g.fillStyle = '#f8fbf9'; g.fillRect(PAD, y, inner, r.h); }
    const mid = y + r.h / 2;
    txt(fmtDate(r.l.tx_date), pos.date, cw.date, mid, font(21), C.muted);
    const top = y + (r.h - (r.name.length * 30 + (r.sub ? 24 : 0))) / 2 + 15;
    r.name.forEach((n, j) => txt(n, pos.prod, cw.prod, top + j * 30, font(24, 600), C.text, 'start'));
    if (r.sub) txt(r.sub, pos.prod, cw.prod, top + r.name.length * 30 + 4, font(19, 700), C.dark, 'start');
    const ul = unitLabel(r.l.unit, lang);
    txt(fmtQty(r.l.quantity), pos.qty, cw.qty, ul ? mid - 11 : mid, font(24), C.text);
    if (ul) txt(ul, pos.qty, cw.qty, mid + 17, font(19, 700), C.dark);
    txt(fmtMoney(r.l.unit_price), pos.rate, cw.rate, mid, font(24), C.text);
    txt(fmtMoney(r.l.total_amount), pos.total, cw.total, mid, font(25, 800), C.text);
    g.fillStyle = C.line; g.fillRect(PAD, y + r.h - 1, inner, 1);
    y += r.h;
  });
  if (!rows.length) y += 60;
  y += 20;

  // Teen box: Total price / Total paid / Unpaid
  const gap = 12, bw = (inner - gap * 2) / 3;
  const st = bill.balance > 0 ? { c: C.red, bg: C.redBg } : bill.balance < 0 ? { c: C.blue, bg: C.blueBg } : { c: C.green, bg: C.soft };
  const boxes = [
    { label: t('bill_total_price'), val: fmtMoney(bill.total_price), c: C.text, bg: '#fff', b: C.line },
    { label: t('bill_total_paid'), val: fmtMoney(bill.total_paid), c: C.text, bg: '#fff', b: C.line },
    { label: bill.balance < 0 ? t('advance') : t('bill_unpaid'), val: fmtMoney(Math.abs(bill.balance)), c: st.c, bg: st.bg, b: st.c },
  ];
  boxes.forEach((b, i) => {
    const bx = PAD + (rtl ? (2 - i) : i) * (bw + gap);
    rect(bx, y, bw, sumH, b.bg, b.b, 14, i === 2 ? 3 : 1.5);
    g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(21, 700); g.fillText(b.label, bx + bw / 2, y + 34);
    g.fillStyle = b.c; g.font = font(i === 2 ? 38 : 33, 800); g.fillText(b.val, bx + bw / 2, y + 82);
  });
  y += sumH + 22;
  g.textAlign = 'center'; g.fillStyle = C.muted; g.font = font(18); g.fillText(`${t('app_name')}`, W / 2, y);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('image'))), 'image/png'));
}

export function safeFileName(s) {
  return String(s || 'bill').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'bill';
}
