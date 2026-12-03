-- Aşama 4 (devam): kapalı ayı yeniden açma.
-- Kapanış kaydı silinmez, geçersiz işaretlenir; ödenmiş kâr payı varken ay açılamaz.

create function public.reopen_period(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_close public.period_closes;
begin
  if not private.has_permission('period.reopen') then
    raise exception 'Ay yeniden açmak için izniniz yok' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'Yeniden açma nedeni gerekli' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('wlu_period_' || v_month::text));
  if not private.is_period_closed(v_month) then
    raise exception 'Ay kapalı değil' using errcode = 'P0001';
  end if;
  select * into v_close from public.period_closes where period_month = v_month and is_valid for update;
  if exists (
    select 1 from public.profit_payouts o
    join public.profit_distributions d on d.id = o.profit_distribution_id
    where d.period_close_id = v_close.id and o.voided_at is null
  ) then
    raise exception 'Bu ayın kâr payı ödenmiş; önce kâr payı ödemelerini iptal edin' using errcode = 'P0001';
  end if;
  update public.period_closes
  set is_valid = false, invalidated_at = now(), invalidated_by = (select auth.uid()), invalidate_reason = trim(p_reason)
  where id = v_close.id;
  update public.periods set closed_at = null, closed_by = null where month = v_month;
end;
$$;

revoke all on function public.reopen_period(date, text) from public, anon, authenticated;
grant execute on function public.reopen_period(date, text) to authenticated;
