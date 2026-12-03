-- Kâr hesabı nakit esasına çevrildi (kullanıcı kararı, 4 Aralık 2026):
-- müşterinin henüz ödemediği para kâra sayılmaz. Hizmet geliri = ay içinde kasaya giren tahsilat.
-- Tahsilat defterden okunur; böylece kapalı aya ait bir tahsilatın sonradan iptali,
-- ters satırın yazıldığı ayın hesabına girer. Ayın alacak toplamı yalnızca bilgi olarak döner (billed).
-- Giderler, maaş borçları ve tedarikçi hakedişleri önceki gibi ait oldukları ayda düşülür.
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
        where r.period_month = b.m_start and r.cancelled_at is null and r.account_kind = k.kind) as billed
    from k
  )
  select jsonb_object_agg(t.kind, jsonb_build_object(
    'service_income', t.service_income,
    'other_income', t.other_income,
    'expenses', t.expenses,
    'payroll', t.payroll,
    'vendors', t.vendors,
    'profit', t.service_income + t.other_income - t.expenses - t.payroll - t.vendors,
    'billed', t.billed))
  from t;
$$;

revoke all on function private.period_totals(date) from public, anon, authenticated;
