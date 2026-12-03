-- Ay başında otomatik üretim: alacaklar, tedarikçi hakedişleri, maaş borçları ve tekrarlayan görevler
-- her ayın 1'inde kendiliğinden üretilir. Sayfalardaki "üret" düğmeleri aynı işi yapmaya devam eder.
--
--   * Zamanlanmış iş veritabanına oturumsuz ve veritabanı sahibi olarak bağlanır. Uygulamadan gelen
--     istekler "authenticator" olarak bağlandığı için bu yolu kullanamaz.
--   * İş ayda bir kez çalışır. Her gün çalışsaydı, iptal edilen bir alacak ertesi gün yeniden üretilirdi.
--   * Sonuç, finance.manage izni olanlara bildirim olarak düşer.

create or replace function private.has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select ((select auth.uid()) is null and session_user in ('postgres', 'supabase_admin'))
    or exists (
      select 1
      from public.profile_roles pr
      join public.profiles pf on pf.id = pr.profile_id
      join public.roles r on r.id = pr.role_id
      join public.role_permissions rp on rp.role_id = r.id
      join public.permissions p on p.id = rp.permission_id
      where pr.profile_id = (select auth.uid())
        and p.key = p_key
        and pf.is_active
        and pf.archived_at is null
        and r.archived_at is null
    );
$$;

create function private.run_monthly_jobs(p_month date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', coalesce(p_month, private.today()))::date;
  v_rec jsonb;
  v_ven jsonb;
  v_pay jsonb;
  v_task jsonb;
  v_failed boolean := false;
begin
  begin v_rec := public.generate_receivables(v_month);
  exception when others then v_rec := jsonb_build_object('error', sqlerrm); v_failed := true; end;
  begin v_ven := public.generate_vendor_accruals(v_month);
  exception when others then v_ven := jsonb_build_object('error', sqlerrm); v_failed := true; end;
  begin v_pay := public.generate_payroll(v_month);
  exception when others then v_pay := jsonb_build_object('error', sqlerrm); v_failed := true; end;
  begin v_task := public.generate_recurring_tasks(v_month);
  exception when others then v_task := jsonb_build_object('error', sqlerrm); v_failed := true; end;

  insert into public.notifications (profile_id, title, body, link)
  select distinct pf.id,
    to_char(v_month, 'MM.YYYY') || ' kayıtları üretildi',
    format('Alacak: %s, tedarikçi hakedişi: %s, tekrarlayan görev: %s.%s',
      coalesce(v_rec ->> 'created', '—'), coalesce(v_ven ->> 'created', '—'), coalesce(v_task ->> 'created', '—'),
      case when v_failed then ' Bir kısmı üretilemedi; ilgili sayfadan elle üretin.' else '' end),
    '/alacaklar'
  from public.profiles pf
  join public.profile_roles pr on pr.profile_id = pf.id
  join public.roles r on r.id = pr.role_id and r.archived_at is null
  join public.role_permissions rp on rp.role_id = r.id
  join public.permissions p on p.id = rp.permission_id and p.key = 'finance.manage'
  where pf.is_active and pf.archived_at is null;

  return jsonb_build_object('month', v_month, 'receivables', v_rec, 'vendors', v_ven, 'payroll', v_pay, 'tasks', v_task);
end;
$$;

revoke all on function private.run_monthly_jobs(date) from public, anon, authenticated;

-- Her ayın 1'i 03:05 UTC (İstanbul 06:05). pg_cron yoksa (yerel test) zamanlama atlanır.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $q$select cron.schedule('wlu-aylik-uretim', '5 3 1 * *', 'select private.run_monthly_jobs()')$q$;
  end if;
end;
$$;
