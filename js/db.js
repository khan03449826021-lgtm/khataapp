// Data ka saara kaam yahin hota hai. Screens seedha database se baat nahi karti.
import { rest, fetchAll, ApiError } from './api.js';
import { cleanUnit } from './units.js';

const nn = (v) => { const s = String(v ?? '').trim(); return s === '' ? null : s; };

function first(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new ApiError('server', 'not saved', 403, 'blocked');
  return rows[0];
}
const REP = 'return=representation';

// ---------- Customers ----------
function withBalance(c, b) {
  return {
    ...c,
    total_purchases: Number(b?.total_purchases) || 0,
    total_paid: Number(b?.total_paid) || 0,
    balance: Number(b?.balance) || 0,
  };
}

export async function listCustomers() {
  const [cs, bs] = await Promise.all([
    fetchAll('customers', { select: 'id,name,phone,address,notes,created_at', is_archived: 'eq.false', order: 'name.asc,id.asc' }),
    fetchAll('customer_balances', { select: '*', order: 'customer_id.asc' }),
  ]);
  const map = new Map(bs.map((b) => [b.customer_id, b]));
  return cs.map((c) => withBalance(c, map.get(c.id)));
}

export async function getCustomer(id) {
  const [rows, bal] = await Promise.all([
    rest('customers', { params: { select: '*', id: `eq.${id}` } }),
    rest('customer_balances', { params: { select: '*', customer_id: `eq.${id}` } }),
  ]);
  return rows[0] ? withBalance(rows[0], bal[0]) : null;
}

// 'unit' sirf tab bhejte hain jab chuna ho (purani entry ka unit hataana ho to null)
const unitField = (u) => (u === undefined ? {} : { unit: cleanUnit(u) });

export async function createCustomer({ name, phone, address, notes }) {
  const rows = await rest('customers', {
    method: 'POST', prefer: REP,
    body: { name: name.trim(), phone: nn(phone), address: nn(address), notes: nn(notes) },
  });
  return first(rows);
}

export async function updateCustomer(id, { name, phone, address, notes }) {
  const rows = await rest('customers', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` },
    body: { name: name.trim(), phone: nn(phone), address: nn(address), notes: nn(notes) },
  });
  return first(rows);
}

// ---------- Bills ----------
const chunk = (arr, n = 50) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };

export async function billTotals(ids) {
  const map = new Map();
  for (const part of chunk(ids)) {
    const rows = await rest('bill_totals', { params: { select: '*', bill_id: `in.(${part.join(',')})` } });
    for (const r of rows) map.set(r.bill_id, { total_price: Number(r.total_price) || 0, total_paid: Number(r.total_paid) || 0, balance: Number(r.balance) || 0 });
  }
  return map;
}
const zero = { total_price: 0, total_paid: 0, balance: 0 };

async function withTotals(bills) {
  const m = await billTotals(bills.map((b) => b.id));
  return bills.map((b) => ({ ...b, ...(m.get(b.id) || zero) }));
}

// Naye bill pehle
export async function listBills(customerId, limit, offset) {
  const rows = await rest('bills', {
    params: { select: '*', customer_id: `eq.${customerId}`, is_deleted: 'eq.false', order: 'bill_date.desc,bill_no.desc', limit, offset },
  });
  return withTotals(rows);
}

// Saare bill (purane pehle) - jama wale form ke liye
export async function allBills(customerId) {
  const rows = await fetchAll('bills', {
    select: '*', customer_id: `eq.${customerId}`, is_deleted: 'eq.false', order: 'bill_date.asc,bill_no.asc',
  });
  return withTotals(rows);
}

export async function linesForBills(ids) {
  // Har tukre ki saari lines (1000 se zyada ho to bhi poori) - pages mein mangwate hain
  let out = [];
  for (const part of chunk(ids)) {
    out = out.concat(await fetchAll('transactions', {
      select: '*', bill_id: `in.(${part.join(',')})`, is_deleted: 'eq.false', order: 'tx_date.asc,created_at.asc,id.asc',
    }));
  }
  return out;
}

export async function getBill(id) {
  const rows = await rest('bills', { params: { select: '*', id: `eq.${id}`, is_deleted: 'eq.false' } });
  if (!rows[0]) return null;
  return (await withTotals(rows))[0];
}

export async function createBill(customerId, { bill_date, note }) {
  return first(await rest('bills', {
    method: 'POST', prefer: REP, body: { customer_id: customerId, bill_date, note: nn(note) },
  }));
}

export async function updateBill(id, { bill_date, note }) {
  return first(await rest('bills', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { bill_date, note: nn(note) },
  }));
}

// Bill chhupana (maal aur jama bhi database ka trigger chhupa deta hai)
export async function deleteBill(id) {
  first(await rest('bills', { method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { is_deleted: true } }));
}

// ---------- Transactions (khareedari ki lines) ----------
export async function getTransaction(id) {
  const rows = await rest('transactions', { params: { select: '*', id: `eq.${id}`, is_deleted: 'eq.false' } });
  return rows[0] || null;
}

export async function createTransaction(customerId, billId, { tx_date, product_name, product_name_ur, quantity, unit_price, initial_paid, unit }) {
  const rows = await rest('transactions', {
    method: 'POST', prefer: REP,
    body: { customer_id: customerId, bill_id: billId, tx_date, product_name: product_name.trim(), product_name_ur: nn(product_name_ur), quantity, unit_price, initial_paid, ...unitField(unit) },
  });
  return first(rows);
}

export async function updateTransaction(id, { tx_date, product_name, product_name_ur, quantity, unit_price, initial_paid, unit }) {
  const rows = await rest('transactions', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` },
    body: { tx_date, product_name: product_name.trim(), product_name_ur: nn(product_name_ur), quantity, unit_price, initial_paid, ...unitField(unit) },
  });
  return first(rows);
}

export async function deleteTransaction(id) {
  first(await rest('transactions', { method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { is_deleted: true } }));
}

export async function initialPaidList(customerId) {
  return fetchAll('transactions', {
    select: 'id,bill_id,tx_date,product_name,product_name_ur,initial_paid,created_at',
    customer_id: `eq.${customerId}`, is_deleted: 'eq.false', initial_paid: 'gt.0', order: 'tx_date.desc,id.asc',
  });
}

// Pehle istemal hui chizon ke naam, Urdu naam aur aakhri rate (suggestion ke liye)
export async function productHints() {
  const rows = await rest('transactions', {
    params: { select: 'product_name,product_name_ur,unit_price', is_deleted: 'eq.false', order: 'created_at.desc', limit: 300 },
  });
  const map = new Map();
  for (const r of rows) {
    if (r.product_name === 'Opening balance' || map.has(r.product_name)) continue;
    map.set(r.product_name, { price: r.unit_price, ur: r.product_name_ur || '' });
  }
  return map;
}

// ---------- Payments ----------
export const listPayments = (customerId) =>
  fetchAll('payments', {
    select: '*', customer_id: `eq.${customerId}`, is_deleted: 'eq.false', order: 'pay_date.desc,created_at.desc,id.desc',
  });

export async function getPayment(id) {
  const rows = await rest('payments', { params: { select: '*', id: `eq.${id}`, is_deleted: 'eq.false' } });
  return rows[0] || null;
}

export async function createPayment(customerId, billId, { amount, pay_date, note }) {
  return first(await rest('payments', {
    method: 'POST', prefer: REP, body: { customer_id: customerId, bill_id: billId, amount, pay_date, note: nn(note) },
  }));
}

export async function updatePayment(id, { amount, pay_date, note, bill_id }) {
  return first(await rest('payments', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { amount, pay_date, note: nn(note), bill_id },
  }));
}

export async function deletePayment(id) {
  first(await rest('payments', { method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { is_deleted: true } }));
}

// ---------- Dashboard: haliya ----------
// Sirf (customer, waqt) chahiye. Har customer ko ek baar dikhane ka kaam util.js karta hai.
export async function recentActivity(n = 100) {
  const [tx, pay] = await Promise.all([
    rest('transactions', { params: { select: 'customer_id,created_at', is_deleted: 'eq.false', order: 'created_at.desc', limit: n } }),
    rest('payments', { params: { select: 'customer_id,created_at', is_deleted: 'eq.false', order: 'created_at.desc', limit: n } }),
  ]);
  return [...tx, ...pay];
}

// ---------- Backup ----------
export async function exportAll() {
  const [customers, bills, transactions, payments, balances] = await Promise.all([
    fetchAll('customers', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('bills', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('transactions', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('payments', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('customer_balances', { select: '*', order: 'customer_id.asc' }),
  ]);
  return { customers, bills, transactions, payments, balances };
}
