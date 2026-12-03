-- Aşama 4 (devam): kapanış önizlemesi ve ay kapatma.
-- Hesap fonksiyonları bir önceki dosyadadır.

create function public.preview_period_close(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (private.has_permission('period.close') and private.has_permission('finance.uninvoiced')
          and private.has_permission('payroll.manage') and private.has_permission('finance.manage')) then
    raise exception 'Ay kapanışı için izniniz yok' using errcode = '42501';
  end if;
  return private.build_period_preview(p_month);
end;
$$;

create function public.close_period(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_preview jsonb;
  v_close_id uuid;
  v_msg text;
begin
  if not (private.has_permission('period.close') and private.has_permission('finance.uninvoiced')
          and private.has_permission('payroll.manage') and private.has_permission('finance.manage')) then
    raise exception 'Ay kapatmak için izniniz yok' using errcode = '42501';
  end if;
  -- Aynı ayı iki kişi aynı anda kapatamasın.
  perform pg_advisory_xact_lock(hashtext('wlu_period_' || v_month::text));
  v_preview := private.build_period_preview(v_month);
  if not (v_preview ->> 'can_close')::boolean then
    select string_agg(c ->> 'message', ' ') into v_msg
    from jsonb_array_elements(v_preview -> 'checks') c where not (c ->> 'ok')::boolean;
    raise exception 'Ay kapatılamaz: %', v_msg using errcode = 'P0001';
  end if;

  insert into public.period_closes (period_month, totals, closed_by)
  values (v_month, v_preview -> 'totals', (select auth.uid()))
  returning id into v_close_id;

  insert into public.profit_distributions (period_close_id, period_month, profile_id, account_kind, share_percent, amount)
  select v_close_id, v_month, d.profile_id, d.account_kind, d.share_percent, d.amount
  from private.profit_split(v_month, v_preview -> 'totals') d;

  update public.periods set closed_at = now(), closed_by = (select auth.uid()) where month = v_month;
  if not found then
    insert into public.periods (month, closed_at, closed_by) values (v_month, now(), (select auth.uid()));
  end if;

  return v_preview || jsonb_build_object('period_close_id', v_close_id);
end;
$$;

revoke all on function public.preview_period_close(date), public.close_period(date) from public, anon, authenticated;
grant execute on function public.preview_period_close(date) to authenticated;
grant execute on function public.close_period(date) to authenticated;
