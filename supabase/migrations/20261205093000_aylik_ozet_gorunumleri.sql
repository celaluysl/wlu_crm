-- Yıllık tablolar ve finans raporu için aylık özetler. Görünümler okuyanın yetkisiyle çalışır;
-- kişi yalnızca görebildiği satırların toplamını görür (faturasız, maaş ve kâr payı satırları dahil).

create view public.ledger_monthly_totals with (security_invoker = true) as
select date_trunc('month', l.entry_date)::date as month, l.account_kind, l.entry_type,
       sum(l.amount)::numeric(14,2) as total
from public.ledger_entries l
group by 1, 2, 3;

create view public.expense_monthly_totals with (security_invoker = true) as
select date_trunc('month', e.expense_date)::date as month, e.account_kind, e.category_id, e.recurring_template_id,
       sum(e.amount)::numeric(14,2) as total, count(*)::integer as entry_count
from public.expenses e
where e.voided_at is null
group by 1, 2, 3, 4;

revoke all on public.ledger_monthly_totals, public.expense_monthly_totals from public, anon, authenticated;
grant select on public.ledger_monthly_totals, public.expense_monthly_totals to authenticated;
