// Data ka saara kaam yahin hota hai. Screens seedha database se baat nahi karti.
import { rest, fetchAll, ApiError } from './api.js';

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

// ---------- Transactions (khareedari ki lines) ----------
export const listTransactions = (customerId, limit, offset) =>
  rest('transactions', {
    params: {
      select: '*', customer_id: `eq.${customerId}`, is_deleted: 'eq.false',
      order: 'tx_date.desc,created_at.desc,id.desc', limit, offset,
    },
  });

export async function getTransaction(id) {
  const rows = await rest('transactions', { params: { select: '*', id: `eq.${id}`, is_deleted: 'eq.false' } });
  return rows[0] || null;
}

export async function createTransaction(customerId, { tx_date, product_name, quantity, unit_price, initial_paid }) {
  const rows = await rest('transactions', {
    method: 'POST', prefer: REP,
    body: { customer_id: customerId, tx_date, product_name: product_name.trim(), quantity, unit_price, initial_paid },
  });
  return first(rows);
}

export async function updateTransaction(id, { tx_date, product_name, quantity, unit_price, initial_paid }) {
  const rows = await rest('transactions', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` },
    body: { tx_date, product_name: product_name.trim(), quantity, unit_price, initial_paid },
  });
  return first(rows);
}

export async function deleteTransaction(id) {
  first(await rest('transactions', { method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { is_deleted: true } }));
}

export async function initialPaidList(customerId) {
  return fetchAll('transactions', {
    select: 'id,tx_date,product_name,initial_paid,created_at',
    customer_id: `eq.${customerId}`, is_deleted: 'eq.false', initial_paid: 'gt.0', order: 'tx_date.desc,id.asc',
  });
}

// Pehle istemal hui chizon ke naam aur aakhri rate (suggestion ke liye)
export async function productHints() {
  const rows = await rest('transactions', {
    params: { select: 'product_name,unit_price', is_deleted: 'eq.false', order: 'created_at.desc', limit: 300 },
  });
  const map = new Map();
  for (const r of rows) if (!map.has(r.product_name)) map.set(r.product_name, r.unit_price);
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

export async function createPayment(customerId, { amount, pay_date, note }) {
  return first(await rest('payments', {
    method: 'POST', prefer: REP, body: { customer_id: customerId, amount, pay_date, note: nn(note) },
  }));
}

export async function updatePayment(id, { amount, pay_date, note }) {
  return first(await rest('payments', {
    method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { amount, pay_date, note: nn(note) },
  }));
}

export async function deletePayment(id) {
  first(await rest('payments', { method: 'PATCH', prefer: REP, params: { id: `eq.${id}` }, body: { is_deleted: true } }));
}

// ---------- Dashboard: haliya ----------
export async function recentEntries(n = 8) {
  const [tx, pay] = await Promise.all([
    rest('transactions', { params: { select: 'id,customer_id,product_name,total_amount,created_at', is_deleted: 'eq.false', order: 'created_at.desc', limit: n } }),
    rest('payments', { params: { select: 'id,customer_id,amount,created_at', is_deleted: 'eq.false', order: 'created_at.desc', limit: n } }),
  ]);
  return [
    ...tx.map((x) => ({ kind: 'tx', customer_id: x.customer_id, label: x.product_name, amount: x.total_amount, created_at: x.created_at })),
    ...pay.map((x) => ({ kind: 'pay', customer_id: x.customer_id, label: '', amount: x.amount, created_at: x.created_at })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, n);
}

// ---------- Backup ----------
export async function exportAll() {
  const [customers, transactions, payments, balances] = await Promise.all([
    fetchAll('customers', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('transactions', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('payments', { select: '*', order: 'created_at.asc,id.asc' }),
    fetchAll('customer_balances', { select: '*', order: 'customer_id.asc' }),
  ]);
  return { customers, transactions, payments, balances };
}
