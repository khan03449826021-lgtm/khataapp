-- =====================================================================
-- DIGITAL KHATA : database setup (v3, bill system)
-- Supabase SQL Editor mein chalayein. Naye aur purane DONO database par chalti hai,
-- aur dobara chalane se koi data nahi mitta.
-- Purane data ka hisaab: har customer ke purane saare maal aur jama raqam
-- us ke "Bill 1" mein chale jate hain. Baqi raqam wahi rehti hai.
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

-- Naya: bill (ek customer ke kai bill ho sakte hain, jaise har mahine ka)
create table if not exists public.bills (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  bill_no     integer not null default 0,           -- trigger khud lagata hai (har customer ka 1, 2, 3...)
  bill_date   date not null default current_date,
  note        text,
  is_deleted  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Purane database mein naye khane
alter table public.transactions add column if not exists bill_id uuid references public.bills(id) on delete restrict;
alter table public.transactions add column if not exists product_name_ur text;
alter table public.transactions add column if not exists unit text check (unit is null or unit in ('kilo','gram','bori','darjan','packet','litre'));
alter table public.payments     add column if not exists bill_id uuid references public.bills(id) on delete restrict;

create index if not exists transactions_customer_idx
  on public.transactions (customer_id, is_deleted, tx_date desc);
create index if not exists payments_customer_idx
  on public.payments (customer_id, is_deleted, pay_date desc);
create index if not exists transactions_created_idx
  on public.transactions (created_at desc);
create index if not exists payments_created_idx
  on public.payments (created_at desc);
create index if not exists bills_customer_idx
  on public.bills (customer_id, is_deleted, bill_date desc);
create unique index if not exists bills_customer_no_idx
  on public.bills (customer_id, bill_no);
create index if not exists transactions_bill_idx
  on public.transactions (bill_id, is_deleted);
create index if not exists payments_bill_idx
  on public.payments (bill_id, is_deleted);

-- ---------- 2) Triggers ------------------------------------------------------

-- Line Total = Quantity x Unit Price (poore rupay mein round)
create or replace function public.khata_tx_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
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

-- Naye bill ka number: us customer ka agla number (mitaye hue bill ka number dobara nahi lagta)
create or replace function public.khata_bill_before_insert()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.bill_no := coalesce((select max(b.bill_no) from public.bills b where b.customer_id = new.customer_id), 0) + 1;
  new.updated_at := now();
  return new;
end $$;

-- Har maal / jama ka bill sahi hona zaroori hai:
--  * bill usi customer ka ho, aur mitaya hua na ho
--  * agar bill nahi diya gaya (purani app) to customer ka sab se naya bill lagta hai
--    (bill na ho to naya ban jata hai)
create or replace function public.khata_assign_bill()
returns trigger language plpgsql set search_path = '' as $$
declare b public.bills%rowtype;
begin
  if new.bill_id is null then
    select * into b from public.bills
      where customer_id = new.customer_id and not is_deleted
      order by bill_no desc limit 1;
    if not found then
      insert into public.bills (customer_id, bill_date) values (new.customer_id, current_date) returning * into b;
    end if;
    new.bill_id := b.id;
  else
    select * into b from public.bills where id = new.bill_id;
    if not found or b.customer_id <> new.customer_id then
      raise exception 'bill does not belong to this customer';
    end if;
    if b.is_deleted and not new.is_deleted then
      raise exception 'bill is deleted';
    end if;
  end if;
  return new;
end $$;

-- Bill mitane par us ka saara maal aur jama raqam bhi chhup jati hai
-- (taake customer ka hisaab aur dashboard khud sahi ho jayen)
create or replace function public.khata_bill_cascade()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_deleted and not old.is_deleted then
    update public.transactions set is_deleted = true where bill_id = new.id and not is_deleted;
    update public.payments     set is_deleted = true where bill_id = new.id and not is_deleted;
  end if;
  return null;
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

drop trigger if exists trg_bills_insert on public.bills;
create trigger trg_bills_insert before insert on public.bills
  for each row execute function public.khata_bill_before_insert();

drop trigger if exists trg_bills_touch on public.bills;
create trigger trg_bills_touch before update on public.bills
  for each row execute function public.khata_touch();

drop trigger if exists trg_bills_cascade on public.bills;
create trigger trg_bills_cascade after update of is_deleted on public.bills
  for each row execute function public.khata_bill_cascade();

drop trigger if exists trg_tx_assign_bill on public.transactions;
create trigger trg_tx_assign_bill before insert or update of bill_id on public.transactions
  for each row execute function public.khata_assign_bill();

drop trigger if exists trg_pay_assign_bill on public.payments;
create trigger trg_pay_assign_bill before insert or update of bill_id on public.payments
  for each row execute function public.khata_assign_bill();

-- ---------- 3) Purana data naye bill mein le jana (sirf jahan bill nahi laga) ------------

do $$
declare
  r record;
  new_bill_id uuid;
begin
  for r in
    select c.id as customer_id,
           least(
             coalesce((select min(x.tx_date)  from public.transactions x where x.customer_id = c.id and x.bill_id is null), date '9999-12-31'),
             coalesce((select min(y.pay_date) from public.payments y     where y.customer_id = c.id and y.bill_id is null), date '9999-12-31')
           ) as first_date
    from public.customers c
    where exists (select 1 from public.transactions x where x.customer_id = c.id and x.bill_id is null)
       or exists (select 1 from public.payments y     where y.customer_id = c.id and y.bill_id is null)
  loop
    insert into public.bills (customer_id, bill_date) values (r.customer_id, r.first_date) returning id into new_bill_id;
    update public.transactions set bill_id = new_bill_id where customer_id = r.customer_id and bill_id is null;
    update public.payments     set bill_id = new_bill_id where customer_id = r.customer_id and bill_id is null;
  end loop;
end $$;

alter table public.transactions alter column bill_id set not null;
alter table public.payments     alter column bill_id set not null;

-- ---------- 4) Hisaab ke views: hamesha asli records se ----------------------------------
-- Customer: Total Purchases, Total Paid (khareedari ke waqt di + payments), Remaining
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

-- Bill: Total price, Total paid, Unpaid (balance) har bill ka alag
create or replace view public.bill_totals
with (security_invoker = true) as
select
  b.id as bill_id,
  coalesce(t.total, 0)::bigint                                        as total_price,
  (coalesce(t.paid, 0) + coalesce(p.paid, 0))::bigint                 as total_paid,
  (coalesce(t.total, 0) - coalesce(t.paid, 0) - coalesce(p.paid, 0))::bigint as balance
from public.bills b
left join (
  select bill_id, sum(total_amount) as total, sum(initial_paid) as paid
  from public.transactions where not is_deleted group by bill_id
) t on t.bill_id = b.id
left join (
  select bill_id, sum(amount) as paid
  from public.payments where not is_deleted group by bill_id
) p on p.bill_id = b.id;

-- ---------- 5) Security: sirf malik ----------------------------------------------

alter table public.customers    enable row level security;
alter table public.bills        enable row level security;
alter table public.transactions enable row level security;
alter table public.payments     enable row level security;

drop policy if exists owner_only on public.customers;
create policy owner_only on public.customers
  for all to authenticated
  using      ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid)
  with check ((select auth.uid()) = '94325d04-5d27-4702-acc4-5aefa42784c1'::uuid);

drop policy if exists owner_only on public.bills;
create policy owner_only on public.bills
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
revoke all on public.customers, public.bills, public.transactions, public.payments,
              public.customer_balances, public.bill_totals
  from anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update on public.customers, public.bills, public.transactions, public.payments to authenticated;
grant select on public.customer_balances, public.bill_totals to authenticated;

-- Supabase ko naye tables/views ki khabar de do
notify pgrst, 'reload schema';

-- =====================================================================
-- Khatam. Ab "Success. No rows returned" nazar aana chahiye.
-- =====================================================================
