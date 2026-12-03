-- Aşama 3 (devam): tedarikçi, maaş ve tekrarlayan gider.
-- Tasarım: docs/VERI-TASARIMI.md, bölüm 5.
--
--   * Tedarikçi hakedişi ve maaş borcu dönemliktir; ödemesi kasadan çıkar ve deftere düşer.
--   * Ödeme, borcu aşamaz. Hesap türü borçla aynı olmalıdır.
--   * Maaş kayıtlarını yalnızca payroll.view izni olan görür. Maaş ödemesinin defter satırı da
--     yalnızca ona görünür; kasa bakiyesi yine de herkes için doğru hesaplanır.

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  tax_office text,
  tax_number text,
  email text,
  phone text,
  iban text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index vendors_name_key on public.vendors (lower(name)) where archived_at is null;

-- Hangi hizmette hangi tedarikçi, aylık hangi tutarla çalışıyor.
create table public.vendor_assignments (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  client_service_id uuid references public.client_services (id),
  start_date date not null,
  end_date date,
  amount numeric(14,2) not null check (amount >= 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint vendor_assignments_dates check (end_date is null or end_date >= start_date)
);
create index vendor_assignments_vendor_idx on public.vendor_assignments (vendor_id);

-- Tedarikçinin dönemlik hakedişi (ona olan borç).
create table public.vendor_accruals (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  assignment_id uuid references public.vendor_assignments (id),
  period_month date not null check (extract(day from period_month) = 1),
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  description text,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index vendor_accruals_assignment_period_key
  on public.vendor_accruals (assignment_id, period_month)
  where assignment_id is not null and cancelled_at is null;
create index vendor_accruals_vendor_idx on public.vendor_accruals (vendor_id);

create table public.vendor_payments (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors (id),
  account_id uuid not null references public.accounts (id),
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index vendor_payments_vendor_idx on public.vendor_payments (vendor_id);

create table public.vendor_payment_allocations (
  id uuid primary key default gen_random_uuid(),
  vendor_payment_id uuid not null references public.vendor_payments (id),
  vendor_accrual_id uuid not null references public.vendor_accruals (id),
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (vendor_payment_id, vendor_accrual_id)
);
create index vendor_payment_allocations_accrual_idx on public.vendor_payment_allocations (vendor_accrual_id);

-- Kişinin tarihli maaşı. Bir kişinin faturalı ve faturasız maaşı ayrı satırlardır.
create table public.salary_configs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  valid_from date not null,
  amount numeric(14,2) not null check (amount >= 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index salary_configs_key
  on public.salary_configs (profile_id, account_kind, valid_from) where archived_at is null;

-- Dönemlik maaş borcu.
create table public.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  period_month date not null check (extract(day from period_month) = 1),
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  source text not null default 'manual' check (source in ('salary', 'manual')),
  description text,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index payroll_entries_salary_key
  on public.payroll_entries (profile_id, account_kind, period_month)
  where source = 'salary' and cancelled_at is null;

create table public.payroll_payments (
  id uuid primary key default gen_random_uuid(),
  payroll_entry_id uuid not null references public.payroll_entries (id),
  account_id uuid not null references public.accounts (id),
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index payroll_payments_entry_idx on public.payroll_payments (payroll_entry_id);

-- Tekrarlayan gider şablonu. Gider kendiliğinden girilmez; ekrandan tek tıkla o aya yazılır.
create table public.recurring_expense_templates (
  id uuid primary key default gen_random_uuid(),
  description text not null check (length(trim(description)) > 0),
  category_id uuid references public.expense_categories (id),
  account_id uuid not null references public.accounts (id),
  amount numeric(14,2) not null check (amount > 0),
  vat_amount numeric(14,2) not null default 0 check (vat_amount >= 0),
  day_of_month integer not null default 1 check (day_of_month between 1 and 28),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint recurring_expense_templates_vat check (vat_amount <= amount)
);

-- Şablondan girilen gider şablonu gösterir; aynı aya ikinci kez girilemez.
alter table public.expenses
  add column recurring_template_id uuid references public.recurring_expense_templates (id);
create unique index expenses_recurring_month_key
  on public.expenses (recurring_template_id, (extract(year from expense_date) * 12 + extract(month from expense_date)))
  where recurring_template_id is not null and voided_at is null;
grant insert (recurring_template_id) on public.expenses to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- Tedarikçi ödemesinin hakedişe sayılması: hakedişi ve ödemeyi aşamaz; tedarikçi ve hesap türü aynı olmalıdır.
create function private.prepare_vendor_payment_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.vendor_payments;
  v_accrual public.vendor_accruals;
  v_sum numeric;
begin
  select * into v_payment from public.vendor_payments where id = new.vendor_payment_id for update;
  select * into v_accrual from public.vendor_accruals where id = new.vendor_accrual_id for update;
  if v_payment.id is null or v_accrual.id is null then
    raise exception 'Ödeme ya da hakediş bulunamadı' using errcode = 'P0002';
  end if;
  if v_payment.voided_at is not null then
    raise exception 'İptal edilmiş ödeme hakedişe sayılamaz' using errcode = 'P0001';
  end if;
  if v_accrual.cancelled_at is not null then
    raise exception 'İptal edilmiş hakedişe ödeme sayılamaz' using errcode = 'P0001';
  end if;
  if v_payment.vendor_id <> v_accrual.vendor_id then
    raise exception 'Ödeme ve hakediş aynı tedarikçiye ait olmalı' using errcode = 'P0001';
  end if;
  if v_payment.account_kind <> v_accrual.account_kind then
    raise exception 'Ödemenin kasası ile hakedişin hesap türü aynı olmalı' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_sum from public.vendor_payment_allocations
  where vendor_accrual_id = new.vendor_accrual_id and id <> new.id;
  if v_sum + new.amount > v_accrual.amount then
    raise exception 'Hakedişin kalanı % TL; daha fazlası sayılamaz', v_accrual.amount - v_sum using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_sum from public.vendor_payment_allocations
  where vendor_payment_id = new.vendor_payment_id and id <> new.id;
  if v_sum + new.amount > v_payment.amount then
    raise exception 'Ödemenin dağıtılmamış kısmı % TL; daha fazlası sayılamaz', v_payment.amount - v_sum using errcode = 'P0001';
  end if;
  new.account_kind := v_payment.account_kind;
  return new;
end;
$$;

create function private.release_vendor_payment_allocations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.voided_at is null and new.voided_at is not null then
    delete from public.vendor_payment_allocations where vendor_payment_id = new.id;
  end if;
  return null;
end;
$$;

-- Ödeme sayılmış hakediş ya da maaş borcu iptal edilemez; iptal edilmiş kayıt değiştirilemez.
-- Değerler: ödemeleri tutan tablo, o tablodaki yabancı anahtar sütunu.
create function private.guard_payable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid numeric;
begin
  if old.cancelled_at is not null then
    raise exception 'İptal edilmiş kayıt değiştirilemez' using errcode = 'P0001';
  end if;
  execute format('select coalesce(sum(amount), 0) from public.%I where %I = $1%s',
    tg_argv[0], tg_argv[1], case when tg_argv[0] = 'payroll_payments' then ' and voided_at is null' else '' end)
    into v_paid using new.id;
  if new.cancelled_at is not null and v_paid > 0 then
    raise exception 'Ödeme yapılmış kayıt iptal edilemez; önce ödemeyi iptal edin' using errcode = 'P0001';
  end if;
  if new.amount < v_paid then
    raise exception 'Tutar ödenen tutarın (%) altına inemez', v_paid using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Maaş ödemesi: borcu aşamaz; kasa ile borcun hesap türü aynı olmalıdır.
create function private.prepare_payroll_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.payroll_entries;
  v_account public.accounts;
  v_paid numeric;
begin
  select * into v_entry from public.payroll_entries where id = new.payroll_entry_id for update;
  select * into v_account from public.accounts where id = new.account_id;
  if v_entry.id is null or v_account.id is null then
    raise exception 'Maaş kaydı ya da kasa bulunamadı' using errcode = 'P0002';
  end if;
  if v_entry.cancelled_at is not null then
    raise exception 'İptal edilmiş maaş kaydına ödeme yapılamaz' using errcode = 'P0001';
  end if;
  if not v_account.is_active or v_account.archived_at is not null then
    raise exception '% kasası kullanımda değil', v_account.name using errcode = 'P0001';
  end if;
  if v_account.account_kind <> v_entry.account_kind then
    raise exception 'Faturalı maaş faturalı kasadan, faturasız maaş faturasız kasadan ödenir' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.payroll_payments
  where payroll_entry_id = new.payroll_entry_id and voided_at is null;
  if v_paid + new.amount > v_entry.amount then
    raise exception 'Maaşın kalanı % TL; daha fazlası ödenemez', v_entry.amount - v_paid using errcode = 'P0001';
  end if;
  new.account_kind := v_account.account_kind;
  return new;
end;
$$;

-- Tekrarlayan gider şablonu: hesap türü seçilen kasadan alınır.
create function private.set_template_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select a.account_kind into new.account_kind from public.accounts a where a.id = new.account_id;
  if new.account_kind is null then
    raise exception 'Kasa bulunamadı' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Kasa bakiyesi: maaş satırlarını göremeyen için de doğru toplam
-- ---------------------------------------------------------------------------

-- Bakiye bütün defter satırlarının toplamıdır. Çağıranın kasayı görme izni yoksa boş döner.
create function private.account_balance(p_account_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.has_permission('finance.view')
         and (a.account_kind = 'invoiced' or private.has_permission('finance.uninvoiced'))
    then (select coalesce(sum(l.amount), 0) from public.ledger_entries l where l.account_id = a.id)
  end
  from public.accounts a where a.id = p_account_id;
$$;

create or replace view public.account_balances with (security_invoker = true) as
select a.id as account_id, coalesce(private.account_balance(a.id), 0)::numeric(14,2) as balance
from public.accounts a;

-- Maaş ödemesinin defter satırını yalnızca payroll.view izni olan görür.
alter policy ledger_entries_select on public.ledger_entries
  using ((select private.has_permission('finance.view'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced')))
         and (entry_type <> 'payroll_payment' or (select private.has_permission('payroll.view'))));

-- ---------------------------------------------------------------------------
-- 4. Görünümler
-- ---------------------------------------------------------------------------

create view public.vendor_accrual_balances with (security_invoker = true) as
select
  v.id as vendor_accrual_id,
  coalesce(p.paid, 0)::numeric(14,2) as paid_amount,
  (v.amount - coalesce(p.paid, 0))::numeric(14,2) as remaining_amount,
  case
    when v.cancelled_at is not null then 'cancelled'
    when coalesce(p.paid, 0) >= v.amount then 'paid'
    when coalesce(p.paid, 0) > 0 then 'partial'
    else 'pending'
  end as status
from public.vendor_accruals v
left join (
  select vendor_accrual_id, sum(amount) as paid from public.vendor_payment_allocations group by vendor_accrual_id
) p on p.vendor_accrual_id = v.id;

create view public.payroll_entry_balances with (security_invoker = true) as
select
  e.id as payroll_entry_id,
  coalesce(p.paid, 0)::numeric(14,2) as paid_amount,
  (e.amount - coalesce(p.paid, 0))::numeric(14,2) as remaining_amount,
  case
    when e.cancelled_at is not null then 'cancelled'
    when coalesce(p.paid, 0) >= e.amount then 'paid'
    when coalesce(p.paid, 0) > 0 then 'partial'
    else 'pending'
  end as status
from public.payroll_entries e
left join (
  select payroll_entry_id, sum(amount) as paid from public.payroll_payments where voided_at is null group by payroll_entry_id
) p on p.payroll_entry_id = e.id;

-- ---------------------------------------------------------------------------
-- 5. Sunucu fonksiyonları
-- ---------------------------------------------------------------------------

-- Ayın tedarikçi hakedişlerini atamalardan üretir. Tekrar çalıştırılabilir.
create function public.generate_vendor_accruals(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_created integer;
begin
  if not private.has_permission('finance.manage') then
    raise exception 'Hakediş üretmek için izniniz yok' using errcode = '42501';
  end if;
  if private.is_period_closed(v_month) then
    raise exception '% ayı kapalı; hakediş üretilemez', to_char(v_month, 'MM.YYYY') using errcode = 'P0001';
  end if;
  insert into public.vendor_accruals (vendor_id, assignment_id, period_month, amount, account_kind, description)
  select a.vendor_id, a.id, v_month, a.amount, a.account_kind,
         coalesce(nullif(trim(a.description), ''), 'Aylık hakediş') || ' · ' || to_char(v_month, 'MM.YYYY')
  from public.vendor_assignments a
  join public.vendors v on v.id = a.vendor_id
  where a.archived_at is null and v.archived_at is null and a.amount > 0
    and a.start_date <= v_month_end and (a.end_date is null or a.end_date >= v_month)
    and not exists (
      select 1 from public.vendor_accruals x
      where x.assignment_id = a.id and x.period_month = v_month and x.cancelled_at is null);
  get diagnostics v_created = row_count;
  return jsonb_build_object('created', v_created);
end;
$$;

-- Ayın maaş borçlarını tarihli maaşlardan üretir. Tekrar çalıştırılabilir.
create function public.generate_payroll(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_created integer;
begin
  if not private.has_permission('payroll.manage') then
    raise exception 'Maaş üretmek için izniniz yok' using errcode = '42501';
  end if;
  if private.is_period_closed(v_month) then
    raise exception '% ayı kapalı; maaş üretilemez', to_char(v_month, 'MM.YYYY') using errcode = 'P0001';
  end if;
  insert into public.payroll_entries (profile_id, period_month, amount, account_kind, source, description)
  select c.profile_id, v_month, c.amount, c.account_kind, 'salary', 'Maaş · ' || to_char(v_month, 'MM.YYYY')
  from (
    select distinct on (s.profile_id, s.account_kind) s.*
    from public.salary_configs s
    where s.archived_at is null and s.valid_from <= v_month_end
    order by s.profile_id, s.account_kind, s.valid_from desc
  ) c
  join public.profiles p on p.id = c.profile_id
  where c.amount > 0 and p.is_active and p.archived_at is null
    and not exists (
      select 1 from public.payroll_entries e
      where e.profile_id = c.profile_id and e.account_kind = c.account_kind
        and e.period_month = v_month and e.source = 'salary' and e.cancelled_at is null);
  get diagnostics v_created = row_count;
  return jsonb_build_object('created', v_created);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. İzin anahtarları
-- ---------------------------------------------------------------------------

insert into public.permissions (key, section, description) values
  ('payroll.view', 'Para', 'Maaşları ve maaş ödemelerini görme'),
  ('payroll.manage', 'Para', 'Maaş belirleme, maaş borcu üretme ve maaş ödeme');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in ('payroll.view', 'payroll.manage')
where r.key = 'partner';

-- ---------------------------------------------------------------------------
-- 7. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'vendors', 'vendor_assignments', 'vendor_accruals', 'vendor_payments', 'vendor_payment_allocations',
    'salary_configs', 'payroll_entries', 'payroll_payments', 'recurring_expense_templates'
  ] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
       for each row execute function private.log_activity(%L)',
      t, case when t in ('salary_configs', 'payroll_entries', 'payroll_payments') then 'payroll.view' else 'finance.view' end);
  end loop;
end;
$$;

create trigger guard_payable before update on public.vendor_accruals
  for each row execute function private.guard_payable('vendor_payment_allocations', 'vendor_accrual_id');
create trigger guard_payable before update on public.payroll_entries
  for each row execute function private.guard_payable('payroll_payments', 'payroll_entry_id');

create trigger set_kind_from_account before insert on public.vendor_payments
  for each row execute function private.set_kind_from_account();
create trigger reject_if_locked before update or delete on public.vendor_payments
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.vendor_payments
  for each row execute function private.post_source_ledger('vendor_payment', '-1', 'payment_date');
create trigger release_vendor_payment_allocations after update on public.vendor_payments
  for each row execute function private.release_vendor_payment_allocations();

create trigger prepare_vendor_payment_allocation before insert or update on public.vendor_payment_allocations
  for each row execute function private.prepare_vendor_payment_allocation();

create trigger prepare_payroll_payment before insert on public.payroll_payments
  for each row execute function private.prepare_payroll_payment();
create trigger reject_if_locked before update or delete on public.payroll_payments
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.payroll_payments
  for each row execute function private.post_source_ledger('payroll_payment', '-1', 'payment_date');

create trigger set_template_kind before insert or update on public.recurring_expense_templates
  for each row execute function private.set_template_kind();

-- ---------------------------------------------------------------------------
-- 8. RLS kuralları
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  v_view text;
  v_manage text;
  v_kind text := '(account_kind = ''invoiced'' or (select private.has_permission(''finance.uninvoiced'')))';
begin
  foreach t in array array[
    'vendors', 'vendor_assignments', 'vendor_accruals', 'vendor_payments', 'vendor_payment_allocations',
    'salary_configs', 'payroll_entries', 'payroll_payments', 'recurring_expense_templates'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  foreach t in array array[
    'vendor_assignments', 'vendor_accruals', 'vendor_payments', 'vendor_payment_allocations',
    'salary_configs', 'payroll_entries', 'payroll_payments', 'recurring_expense_templates'
  ] loop
    if t in ('salary_configs', 'payroll_entries', 'payroll_payments') then
      v_view := 'payroll.view';
      v_manage := 'payroll.manage';
    else
      v_view := 'finance.view';
      v_manage := 'finance.manage';
    end if;
    execute format(
      'create policy %I on public.%I for select to authenticated
       using ((select private.has_permission(%L)) and %s)', t || '_select', t, v_view, v_kind);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check ((select private.has_permission(%L)) and %s)', t || '_insert', t, v_manage, v_kind);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using ((select private.has_permission(%L)) and %s)
       with check ((select private.has_permission(%L)) and %s)', t || '_update', t, v_manage, v_kind, v_manage, v_kind);
  end loop;

  execute format(
    'create policy vendor_payment_allocations_delete on public.vendor_payment_allocations for delete to authenticated
     using ((select private.has_permission(''finance.manage'')) and %s)', v_kind);
end;
$$;

create policy vendors_select on public.vendors for select to authenticated
  using ((select private.has_permission('finance.view')));
create policy vendors_insert on public.vendors for insert to authenticated
  with check ((select private.has_permission('finance.manage')));
create policy vendors_update on public.vendors for update to authenticated
  using ((select private.has_permission('finance.manage')))
  with check ((select private.has_permission('finance.manage')));

-- ---------------------------------------------------------------------------
-- 9. İzinler
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon;
revoke all on function public.generate_vendor_accruals(date), public.generate_payroll(date) from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function private.account_balance(uuid) to authenticated;
grant execute on function public.generate_vendor_accruals(date) to authenticated;
grant execute on function public.generate_payroll(date) to authenticated;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('vendors', 'name, tax_office, tax_number, email, phone, iban, notes', 'name, tax_office, tax_number, email, phone, iban, notes, archived_at', false),
      ('vendor_assignments', 'vendor_id, client_service_id, start_date, end_date, amount, account_kind, description', 'end_date, description, archived_at', false),
      ('vendor_accruals', 'vendor_id, period_month, amount, account_kind, description', 'amount, description, cancelled_at, cancel_reason', false),
      ('vendor_payments', 'vendor_id, account_id, payment_date, amount, notes', 'notes, voided_at, void_reason', false),
      ('vendor_payment_allocations', 'vendor_payment_id, vendor_accrual_id, amount', null, true),
      ('salary_configs', 'profile_id, valid_from, amount, account_kind, notes', 'notes, archived_at', false),
      ('payroll_entries', 'profile_id, period_month, amount, account_kind, description', 'amount, description, cancelled_at, cancel_reason', false),
      ('payroll_payments', 'payroll_entry_id, account_id, payment_date, amount, notes', 'notes, voided_at, void_reason', false),
      ('recurring_expense_templates', 'description, category_id, account_id, amount, vat_amount, day_of_month',
                                      'description, category_id, account_id, amount, vat_amount, day_of_month, archived_at', false)
    ) as g (tbl, ins, upd, del)
  loop
    execute format('revoke all on public.%I from authenticated', r.tbl);
    execute format('grant select on public.%I to authenticated', r.tbl);
    execute format('grant insert (%s) on public.%I to authenticated', r.ins, r.tbl);
    if r.upd is not null then
      execute format('grant update (%s) on public.%I to authenticated', r.upd, r.tbl);
    end if;
    if r.del then
      execute format('grant delete on public.%I to authenticated', r.tbl);
    end if;
  end loop;
end;
$$;

revoke all on public.account_balances, public.vendor_accrual_balances, public.payroll_entry_balances from authenticated;
grant select on public.account_balances, public.vendor_accrual_balances, public.payroll_entry_balances to authenticated;
