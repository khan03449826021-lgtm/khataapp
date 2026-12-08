-- =====================================================================
-- DIGITAL KHATA : database setup (Supabase SQL Editor mein EK BAAR chalayein)
-- Is script ko dobara chalana bhi mehfooz hai (data nahi mitta).
-- Sirf is User ID ko data tak rasai milegi:
--   94325d04-5d27-4702-acc4-5aefa42784c1
-- =====================================================================

-- ---------- 1) Tables ----------------------------------------------------

create table if not exists public.customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) > 0),
  phone       text,
  address     text,
  notes       text,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references public.customers(id) on delete restrict,
  tx_date       date not null default current_date,
  product_name  text not null check (length(btrim(product_name)) > 0),
  quantity      numeric(12,3) not null check (quantity > 0 and quantity <= 100000),
  unit_price    bigint not null check (unit_price > 0 and unit_price <= 10000000),
  total_amount  bigint not null default 0,          -- trigger khud nikalta hai
  initial_paid  bigint not null default 0 check (initial_paid >= 0 and initial_paid <= 1000000000),
  is_deleted    boolean not null default false,     -- "mitana" = sirf chhupana
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  amount      bigint not null check (amount > 0 and amount <= 1000000000),
  pay_date    date not null default current_date,
  note        text,
  is_deleted  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists transactions_customer_idx
  on public.transactions (customer_id, is_deleted, tx_date desc);
create index if not exists payments_customer_idx
  on public.payments (customer_id, is_deleted, pay_date desc);
create index if not exists transactions_created_idx
  on public.transactions (created_at desc);
create index if not exists payments_created_idx
  on public.payments (created_at desc);

-- ---------- 2) Triggers: total khud banana, updated_at khud lagana ------------

create or replace function public.khata_tx_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Line Total = Quantity x Unit Price (poore rupay mein round)
  new.total_amount := round(new.quantity * new.unit_price)::bigint;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.khata_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_tx_before_write on public.transactions;
create trigger trg_tx_before_write before insert or update on public.transactions
  for each row execute function public.khata_tx_before_write();

drop trigger if exists trg_customers_touch on public.customers;
create trigger trg_customers_touch before update on public.customers
  for each row execute function public.khata_touch();

drop trigger if exists trg_payments_touch on public.payments;
create trigger trg_payments_touch before update on public.payments
  for each row execute function public.khata_touch();

-- ---------- 3) Balance view: hamesha asli records se hisaab -------------------
-- Total Purchases = sab (na mitaye gaye) transactions ka total
-- Total Paid      = khareedari ke waqt di gayi raqam + sab payments
-- Remaining       = Total Purchases - Total Paid
-- (Yeh kisi se haath se likhi nahi jati, isliye ghalti nahi ho sakti.)

create or replace view public.customer_balances
with (security_invoker = true) as
select
  c.id as customer_id,
  coalesce(t.purchases, 0)::bigint                                   as total_purchases,
  (coalesce(t.initial_paid, 0) + coalesce(p.paid, 0))::bigint        as total_paid,
  (coalesce(t.purchases, 0) - coalesce(t.initial_paid, 0) - coalesce(p.paid, 0))::bigint as balance
from public.customers c
left join (
  select customer_id, sum(total_amount) as purchases, sum(initial_paid) as initial_paid
  from public.transactions where not is_deleted group by customer_id
) t on t.customer_id = c.id
left join (
  select customer_id, sum(amount) as paid
  from public.payments where not is_deleted group by customer_id
) p on p.customer_id = c.id;

-- ---------- 4) Security: sirf malik ----------------------------------------------

alter table public.customers    enable row level security;
alter table public.transactions enable row level security;
alter table public.payments     enable row level security;

drop policy if exists owner_only on public.customers;
create policy owner_only on public.customers
  for all to authenticated
  using      ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid)
  with check ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid);

drop policy if exists owner_only on public.transactions;
create policy owner_only on public.transactions
  for all to authenticated
  using      ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid)
  with check ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid);

drop policy if exists owner_only on public.payments;
create policy owner_only on public.payments
  for all to authenticated
  using      ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid)
  with check ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid);

-- Pehle sab rasai band, phir sirf zaroori rasai do.
-- (anon = bina login wala; usay KUCH nahi milta. DELETE kisi ko nahi: sirf "chhupana".)
revoke all on public.customers, public.transactions, public.payments, public.customer_balances
  from anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update on public.customers, public.transactions, public.payments to authenticated;
grant select on public.customer_balances to authenticated;

-- =====================================================================
-- Khatam. Ab "Success. No rows returned" nazar aana chahiye.
-- =====================================================================
