-- Ay başı otomatik üretimin testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
begin;

create schema t;
grant usage on schema t to anon, authenticated;

create function t.reddedilmeli(p_ad text, p_sql text) returns void language plpgsql as $$
declare v_ok boolean := false;
begin
  begin
    execute p_sql;
    v_ok := true;
  exception when others then
    raise notice 'TAMAM  %  (%)', p_ad, sqlerrm;
  end;
  if v_ok then raise exception 'BAŞARISIZ  %: reddedilmesi gerekirdi', p_ad; end if;
end $$;

create function t.satir(p_ad text, p_beklenen bigint, p_sql text) returns void language plpgsql as $$
declare v_n bigint;
begin
  execute p_sql;
  get diagnostics v_n = row_count;
  if v_n <> p_beklenen then
    raise exception 'BAŞARISIZ  %: % satır beklendi, % geldi', p_ad, p_beklenen, v_n;
  end if;
  raise notice 'TAMAM  %', p_ad;
end $$;

create function t.esit(p_ad text, p_beklenen numeric, p_sql text) returns void language plpgsql as $$
declare v numeric;
begin
  execute p_sql into v;
  if v is distinct from p_beklenen then
    raise exception 'BAŞARISIZ  %: % beklendi, % geldi', p_ad, p_beklenen, v;
  end if;
  raise notice 'TAMAM  %', p_ad;
end $$;
grant execute on all functions in schema t to anon, authenticated;
create function t.giris(p_son text) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000' || p_son || '"}', true);
$$;
grant execute on function t.giris(text) to authenticated;

-- Kullanıcılar: b1 ortak, b2 ekip üyesi
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'uye@test.local', '{"full_name": "Üye"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b2', 'member')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

update public.app_settings set value = 'false' where key = 'prices_include_vat';
insert into public.clients (id, name) values ('00000000-0000-0000-0000-00000000d001', 'Acme');
insert into public.services (id, name, default_billing_period) values ('00000000-0000-0000-0000-00000000c001', 'SEO', 'monthly');
insert into public.client_services (id, client_id, service_id, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly');
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate)
values ('00000000-0000-0000-0000-00000000e001', '2026-01-01', 1000, 'invoiced', 20);
insert into public.recurring_task_templates (title, client_service_id) values ('Aylık rapor', '00000000-0000-0000-0000-00000000e001');

-- Zamanlanmış iş: oturumsuz, veritabanı sahibi olarak
select t.esit('otomatik iş alacağı üretir', 1, $$select (private.run_monthly_jobs('2026-03-10') #>> '{receivables,created}')::numeric$$);
select t.satir('alacak ayın ilk gününe yazılır', 1, $$select 1 from public.receivables where period_month = '2026-03-01'$$);
select t.satir('tekrarlayan görev üretilir', 1, $$select 1 from public.tasks where period_month = '2026-03-01'$$);
select t.satir('bildirim yalnızca izni olana düşer', 1, $$
  select 1 from public.notifications where profile_id = '00000000-0000-0000-0000-0000000000b1' and title like '03.2026%'$$);
select t.satir('üyeye üretim bildirimi düşmez', 0, $$
  select 1 from public.notifications where profile_id = '00000000-0000-0000-0000-0000000000b2' and title like '03.2026%'$$);
select t.esit('ikinci çalıştırma yeniden üretmez', 0, $$select (private.run_monthly_jobs('2026-03-01') #>> '{receivables,created}')::numeric$$);
select t.satir('alacak tek kalır', 1, $$select 1 from public.receivables$$);

set local role authenticated;

-- Ekip üyesi: ne otomatik işi ne üreticiyi çalıştırabilir
select t.giris('b2');
select t.reddedilmeli('üye otomatik işi çalıştıramaz', $$select private.run_monthly_jobs('2026-04-01')$$);
select t.reddedilmeli('üye alacak üretemez', $$select public.generate_receivables('2026-04-01')$$);
select t.satir('üye para kayıtlarını göremez', 0, $$select 1 from public.receivables$$);

-- Ortak: otomatik iş kapalı, düğme açık
select t.giris('b1');
select t.reddedilmeli('ortak da otomatik işi doğrudan çalıştıramaz', $$select private.run_monthly_jobs('2026-04-01')$$);
select t.esit('ortak düğmeyle üretir', 1, $$select (public.generate_receivables('2026-04-01') ->> 'created')::numeric$$);

reset role;
select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
