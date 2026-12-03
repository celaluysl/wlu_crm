-- Aşama 4 (devam): ay kapanışının hesap fonksiyonları.
-- Tablolar ve kurallar bir önceki dosyadadır.

-- Ayın hesap türü başına toplamları. Gider ve hizmet dışı gelir defterden okunur; böylece
-- kapalı aya ait bir kaydın sonradan iptali, ters satırın yazıldığı ayın hesabına girer.
create function private.period_totals(p_month date)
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
      (select coalesce(sum(r.gross_amount), 0) from public.receivables r, b
        where r.period_month = b.m_start and r.cancelled_at is null and r.account_kind = k.kind) as service_income,
      (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'other_income' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as other_income,
      (select coalesce(-sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'expense' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as expenses,
      (select coalesce(sum(e.amount), 0) from public.payroll_entries e, b
        where e.period_month = b.m_start and e.cancelled_at is null and e.account_kind = k.kind) as payroll,
      (select coalesce(sum(v.amount), 0) from public.vendor_accruals v, b
        where v.period_month = b.m_start and v.cancelled_at is null and v.account_kind = k.kind) as vendors,
      (select coalesce(sum(l.amount), 0) from public.ledger_entries l, b
        where l.entry_type = 'payment' and l.entry_date between b.m_start and b.m_end and l.account_kind = k.kind) as collected
    from k
  )
  select jsonb_object_agg(t.kind, jsonb_build_object(
    'service_income', t.service_income,
    'other_income', t.other_income,
    'expenses', t.expenses,
    'payroll', t.payroll,
    'vendors', t.vendors,
    'profit', t.service_income + t.other_income - t.expenses - t.payroll - t.vendors,
    'collected', t.collected))
  from t;
$$;

-- Kârın ortaklara bölünmesi. Kuruş farkı son ortağa yazılır; payların toplamı kâra eşittir.
create function private.profit_split(p_month date, p_totals jsonb)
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
    select e.key as account_kind, (e.value ->> 'profit')::numeric as profit from jsonb_each(p_totals) e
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

-- Üretici fonksiyonu deneme olarak çalıştırır, sonucunu alır ve yazdıklarını geri alır.
create function private.dry_run_generate(p_what text, p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  begin
    v := case p_what
      when 'receivables' then public.generate_receivables(p_month)
      when 'vendors' then public.generate_vendor_accruals(p_month)
      else public.generate_payroll(p_month)
    end;
    raise exception using errcode = 'WLU01', message = v::text;
  exception when sqlstate 'WLU01' then
    v := sqlerrm::jsonb;
  end;
  return v;
end;
$$;

-- Kapanışın kontrolü ve önizlemesi. Hiçbir şey yazmaz.
create function private.build_period_preview(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_checks jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_ok boolean := true;
  v_closed boolean := private.is_period_closed(v_month);
  v_res jsonb;
  v_n integer;
  v_share_total numeric;
  v_totals jsonb;
  v_dist jsonb;
begin
  if v_closed then
    v_checks := v_checks || jsonb_build_object('key', 'open', 'ok', false, 'message', 'Ay zaten kapalı.');
    v_ok := false;
  end if;

  if v_month_end >= private.today() then
    v_checks := v_checks || jsonb_build_object('key', 'ended', 'ok', false, 'message', 'Ay henüz bitmedi.');
    v_ok := false;
  else
    v_checks := v_checks || jsonb_build_object('key', 'ended', 'ok', true, 'message', 'Ay bitti.');
  end if;

  if not v_closed then
    v_res := private.dry_run_generate('receivables', v_month);
    v_n := (v_res ->> 'created')::integer;
    v_checks := v_checks || jsonb_build_object('key', 'receivables', 'ok', v_n = 0, 'message',
      case when v_n = 0 then 'Dönem alacakları üretilmiş.' else v_n || ' hizmetin alacağı üretilmemiş.' end);
    v_ok := v_ok and v_n = 0;
    if coalesce((v_res ->> 'skipped_no_price')::integer, 0) > 0 then
      v_warnings := v_warnings || to_jsonb((v_res ->> 'skipped_no_price') || ' aktif hizmetin fiyatı yok; alacak üretilmedi.');
    end if;

    v_n := (private.dry_run_generate('vendors', v_month) ->> 'created')::integer;
    v_checks := v_checks || jsonb_build_object('key', 'vendors', 'ok', v_n = 0, 'message',
      case when v_n = 0 then 'Tedarikçi hakedişleri tamam.' else v_n || ' tedarikçi hakedişi üretilmemiş.' end);
    v_ok := v_ok and v_n = 0;

    v_n := (private.dry_run_generate('payroll', v_month) ->> 'created')::integer;
    v_checks := v_checks || jsonb_build_object('key', 'payroll', 'ok', v_n = 0, 'message',
      case when v_n = 0 then 'Maaşlar girilmiş.' else v_n || ' maaş kaydı üretilmemiş.' end);
    v_ok := v_ok and v_n = 0;
  end if;

  select sum(ps.share_percent) into v_share_total from public.partner_shares ps
  where ps.valid_from = (select max(x.valid_from) from public.partner_shares x where x.valid_from <= v_month);
  if v_share_total is distinct from 100 then
    v_checks := v_checks || jsonb_build_object('key', 'shares', 'ok', false, 'message',
      case when v_share_total is null then 'Bu ay için ortak payları tanımlı değil.'
           else 'Ortak paylarının toplamı 100 değil.' end);
    v_ok := false;
  else
    v_checks := v_checks || jsonb_build_object('key', 'shares', 'ok', true, 'message', 'Ortak payları tanımlı.');
  end if;

  v_totals := private.period_totals(v_month);
  select coalesce(jsonb_agg(jsonb_build_object(
      'profile_id', d.profile_id,
      'full_name', coalesce(nullif(p.full_name, ''), p.email),
      'account_kind', d.account_kind,
      'share_percent', d.share_percent,
      'amount', d.amount) order by d.account_kind, p.full_name), '[]'::jsonb)
    into v_dist
  from private.profit_split(v_month, v_totals) d
  join public.profiles p on p.id = d.profile_id;

  return jsonb_build_object(
    'month', v_month, 'can_close', v_ok, 'checks', v_checks, 'warnings', v_warnings,
    'totals', v_totals, 'distributions', v_dist);
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function private.account_balance(uuid) to authenticated;
