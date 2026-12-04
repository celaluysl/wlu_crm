-- Eski sistemde olup yenisinde eksik kalan kurallar (5 Aralık 2026):
-- 1. Kasa hedefi: kasada sabit tutulmak istenen tutar. Ay kapanışı önce kasayı hedefe tamamlar, kalanı ortaklara böler.
-- 2. Hizmette ödeme vadesi (gün) ve alacağın dönem başında mı sonunda mı doğduğu.
-- 3. Gider kalemi: aylık tekrar eden ya da ihtiyaca göre girilen; etkin ya da pasif.
-- 4. Hizmette "white-label" işareti.
-- Hiçbir satır silinmez; hedefi olmayan kasada kapanış hesabı önceki gibidir.

alter table public.accounts
  add column target_balance numeric(14,2),
  add constraint accounts_target_balance check (target_balance is null or target_balance >= 0);
grant insert (target_balance) on public.accounts to authenticated;
grant update (target_balance) on public.accounts to authenticated;

alter table public.client_services
  add column payment_due_days integer not null default 0,
  add column bills_at text not null default 'period_start',
  add column is_white_label boolean not null default false,
  add constraint client_services_payment_due_days check (payment_due_days between 0 and 365),
  add constraint client_services_bills_at check (bills_at in ('period_start', 'period_end'));
grant insert (payment_due_days, bills_at, is_white_label) on public.client_services to authenticated;
grant update (payment_due_days, bills_at, is_white_label) on public.client_services to authenticated;

alter table public.recurring_expense_templates
  add column frequency text not null default 'monthly',
  add column is_active boolean not null default true,
  add constraint recurring_expense_templates_frequency check (frequency in ('monthly', 'on_demand'));
grant insert (frequency, is_active) on public.recurring_expense_templates to authenticated;
grant update (frequency, is_active) on public.recurring_expense_templates to authenticated;

-- Alacağın vadesi: dönem başı (ya da sonu) + hizmetin ödeme vadesi.
create or replace function public.generate_receivables(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_created integer := 0;
  v_no_price integer := 0;
  v_paused integer := 0;
  s record;
  v_price public.client_service_prices;
  v_months integer;
  v_step integer;
  v_start date;
  v_net numeric;
begin
  if not private.has_permission('finance.manage') then
    raise exception 'Alacak üretmek için izniniz yok' using errcode = '42501';
  end if;
  if private.is_period_closed(v_month) then
    raise exception '% ayı kapalı; alacak üretilemez', to_char(v_month, 'MM.YYYY') using errcode = 'P0001';
  end if;

  for s in
    select cs.*, sv.name as service_name
    from public.client_services cs
    join public.services sv on sv.id = cs.service_id
    join public.clients c on c.id = cs.client_id
    where cs.archived_at is null and c.archived_at is null
      and cs.start_date <= v_month_end
      and (cs.end_date is null or cs.end_date >= v_month)
      and not exists (
        select 1 from public.receivables r
        where r.client_service_id = cs.id and r.period_month = v_month
          and r.source = 'service_period' and r.cancelled_at is null)
  loop
    v_months := (extract(year from v_month) - extract(year from s.start_date))::integer * 12
              + (extract(month from v_month) - extract(month from s.start_date))::integer;
    v_step := case s.billing_period
      when 'monthly' then 1
      when 'yearly' then 12
      when 'custom' then s.period_months
      else 0 end;
    if v_step = 0 then
      continue when v_months <> 0;
      v_step := 1;
    else
      continue when v_months % v_step <> 0;
    end if;

    v_start := greatest(v_month, s.start_date);
    if exists (
      select 1 from public.client_service_pauses p
      where p.client_service_id = s.id and p.archived_at is null
        and p.paused_from <= v_start and (p.resumed_on is null or p.resumed_on > v_month_end)
    ) then
      v_paused := v_paused + 1;
      continue;
    end if;

    select * into v_price from public.client_service_prices p
    where p.client_service_id = s.id and p.archived_at is null and p.valid_from <= v_month_end
    order by p.valid_from desc limit 1;
    if not found then
      v_no_price := v_no_price + 1;
      continue;
    end if;

    v_net := case when v_price.amount_includes_vat
      then round(v_price.amount / (1 + v_price.vat_rate / 100), 2)
      else v_price.amount end;

    insert into public.receivables
      (client_id, client_service_id, source, period_month, period_start, period_end, due_date,
       account_kind, net_amount, vat_rate, description)
    values (
      s.client_id, s.id, 'service_period', v_month, v_start,
      least((v_month + make_interval(months => v_step) - interval '1 day')::date, coalesce(s.end_date, 'infinity'::date)),
      (case when s.bills_at = 'period_end' then least((v_month + make_interval(months => v_step) - interval '1 day')::date, coalesce(s.end_date, 'infinity'::date)) else v_start end) + s.payment_due_days,
      v_price.account_kind, v_net, v_price.vat_rate,
      coalesce(nullif(trim(s.name), ''), s.service_name) || ' · ' || to_char(v_month, 'MM.YYYY'));
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object('created', v_created, 'skipped_no_price', v_no_price, 'skipped_paused', v_paused);
end;
$$;

-- Ayın toplamları. Önceki hesaba kasa hedefi eklendi:
--   cash_end      : ay sonunda o türdeki kasaların toplamı
--   owed          : ay sonu itibarıyla ödenmemiş maaş, tedarikçi hakedişi ve önceki ayların kâr payı
--   target        : etkin kasaların hedef toplamı
--   reserve       : bu ayın kârından kasada bırakılan kısım
--   distributable : ortaklara bölünen kısım (kâr - reserve)
-- Kasanın bu ayın kârından önceki durumu = cash_end - owed - kâr. Hedefin altındaysa aradaki fark,
-- kârı aşmamak üzere kasada bırakılır. Zarar ayında kasada bir şey bırakılmaz.
create or replace function private.period_totals(p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select date_trunc('month', p_month)::date as m_start,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date as m_end
  ),
  k as (select unnest(array['invoiced', 'uninvoiced']) as kind),
  t as (
    select k.kind,
      (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'payment' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as service_income,
      (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'other_income' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as other_income,
      (select coalesce(-sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'expense' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as expenses,
      (select coalesce(sum(e.amount), 0) from public.payroll_entries e, b
        where e.period_month = b.m_start and e.cancelled_at is null and e.account_kind = k.kind) as payroll,
      (select coalesce(sum(v.amount), 0) from public.vendor_accruals v, b
        where v.period_month = b.m_start and v.cancelled_at is null and v.account_kind = k.kind) as vendors,
      (select coalesce(sum(r.gross_amount), 0) from public.receivables r, b
        where r.period_month = b.m_start and r.cancelled_at is null and r.account_kind = k.kind) as billed,
      (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_date <= b.m_end and l.account_kind = k.kind) as cash_end,
      (select coalesce(sum(a.target_balance), 0) from public.accounts a
        where a.account_kind = k.kind and a.archived_at is null and a.is_active) as target,
      (select coalesce(sum(e.amount), 0) from public.payroll_entries e, b
        where e.period_month <= b.m_start and e.cancelled_at is null and e.account_kind = k.kind)
      + (select coalesce(sum(v.amount), 0) from public.vendor_accruals v, b
        where v.period_month <= b.m_start and v.cancelled_at is null and v.account_kind = k.kind)
      + (select coalesce(sum(d.amount), 0) from public.profit_distributions d
          join public.period_closes pc on pc.id = d.period_close_id, b
        where pc.is_valid and d.period_month < b.m_start and d.amount > 0 and d.account_kind = k.kind)
      + (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type in ('payroll_payment', 'vendor_payment', 'profit_payout')
          and l.entry_date <= b.m_end and l.account_kind = k.kind) as owed
    from k
  ),
  p as (
    select t.*, t.service_income + t.other_income - t.expenses - t.payroll - t.vendors as profit from t
  ),
  r as (
    select p.*,
      case when p.target > 0 and p.profit > 0
        then least(p.profit, greatest(p.target - (p.cash_end - p.owed - p.profit), 0))
        else 0 end as reserve
    from p
  )
  select jsonb_object_agg(r.kind, jsonb_build_object(
    'service_income', r.service_income,
    'other_income', r.other_income,
    'expenses', r.expenses,
    'payroll', r.payroll,
    'vendors', r.vendors,
    'profit', r.profit,
    'billed', r.billed,
    'cash_end', r.cash_end,
    'owed', r.owed,
    'target', r.target,
    'reserve', r.reserve,
    'distributable', r.profit - r.reserve))
  from r;
$$;

-- Ortaklara bölünen tutar artık "distributable"dır; payların toplamı ona tam eşittir.
-- Eski kapanış kayıtlarında bu alan yoktur; onlarda kârın tamamı bölünür.
create or replace function private.profit_split(p_month date, p_totals jsonb)
returns table (profile_id uuid, account_kind text, share_percent numeric, amount numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (
    select ps.profile_id, ps.share_percent,
           row_number() over (order by ps.share_percent, ps.profile_id) as rn,
           count(*) over () as n
    from public.partner_shares ps
    where ps.valid_from = (
      select max(x.valid_from) from public.partner_shares x where x.valid_from <= date_trunc('month', p_month)::date)
  ),
  k as (
    select e.key as account_kind,
           coalesce((e.value ->> 'distributable')::numeric, (e.value ->> 'profit')::numeric) as profit
    from jsonb_each(p_totals) e
  ),
  x as (
    select s.profile_id, k.account_kind, s.share_percent, s.rn, s.n, k.profit,
           round(k.profit * s.share_percent / 100, 2) as part
    from s cross join k
  )
  select x.profile_id, x.account_kind, x.share_percent,
    case when x.rn = x.n
      then x.profit - coalesce(sum(x.part) over (
             partition by x.account_kind order by x.rn rows between unbounded preceding and 1 preceding), 0)
      else x.part
    end
  from x;
$$;

revoke all on function private.period_totals(date), private.profit_split(date, jsonb) from public, anon, authenticated;
revoke all on function public.generate_receivables(date) from public, anon;
