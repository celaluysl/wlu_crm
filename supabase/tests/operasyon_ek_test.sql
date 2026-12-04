-- Görüşme kaydı, hatırlatma, süre sayacı ve bahsetme bildirimi kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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

-- Kullanıcılar: b1 ortak, b3 satış (müşteri görür), b5 ve b6 rolsüz
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'satis@test.local', '{"full_name": "Satış"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'uye@test.local', '{"full_name": "Üye"}'),
  ('00000000-0000-0000-0000-0000000000b6', 'diger@test.local', '{"full_name": "Diğer"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b3', 'sales')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

insert into public.clients (id, name) values ('00000000-0000-0000-0000-00000000d001', 'Acme');
insert into public.services (id, name, default_vat_rate) values ('00000000-0000-0000-0000-00000000e001', 'SEO', 20);
insert into public.client_services (id, client_id, service_id, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', '2026-01-01', 'monthly');
insert into public.client_service_members (client_service_id, profile_id) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b5');
insert into public.tasks (id, title, client_service_id) values
  ('00000000-0000-0000-0000-00000000a001', 'Rapor hazırla', '00000000-0000-0000-0000-00000000c001');

select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);

-- Ortak
select t.giris('b1');
set local role authenticated;
select t.satir('müşteriye seviye ve sektör yazılır', 1, $$
  update public.clients set level = 'A', sector = 'İnşaat' where id = '00000000-0000-0000-0000-00000000d001'$$);
select t.reddedilmeli('bilinmeyen seviye reddedilir', $$
  update public.clients set level = 'Z' where id = '00000000-0000-0000-0000-00000000d001'$$);
select t.satir('hizmete rapor günü yazılır', 1, $$
  update public.client_services set report_required = true, report_day = 5 where id = '00000000-0000-0000-0000-00000000c001'$$);
select t.reddedilmeli('29. gün reddedilir', $$
  update public.client_services set report_day = 29 where id = '00000000-0000-0000-0000-00000000c001'$$);
select t.satir('ortak görüşme ekler', 1, $$
  insert into public.client_interactions (client_id, kind, occurred_on, summary, next_step)
  values ('00000000-0000-0000-0000-00000000d001', 'meeting', '2026-12-01', 'Yıllık plan konuşuldu', 'Teklif gönder')$$);
select t.reddedilmeli('boş özet reddedilir', $$
  insert into public.client_interactions (client_id, occurred_on, summary)
  values ('00000000-0000-0000-0000-00000000d001', '2026-12-01', '  ')$$);
select t.satir('ortak üyeye hatırlatma kurar', 1, $$
  insert into public.reminders (profile_id, client_id, remind_on, note)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000d001', '2026-12-10', 'Müşteriyi ara')$$);
select t.satir('kuran kişi hatırlatmayı görür', 1, $$select 1 from public.reminders$$);

-- Hizmet ekibindeki üye
select t.giris('b5');
select t.satir('üye müşterinin görüşmelerini görür', 1, $$select 1 from public.client_interactions$$);
select t.satir('üye görüşme ekler', 1, $$
  insert into public.client_interactions (client_id, kind, occurred_on, summary)
  values ('00000000-0000-0000-0000-00000000d001', 'call', '2026-12-02', 'Telefonla görüşüldü')$$);
select t.satir('üye kendi görüşmesini düzeltir', 1, $$
  update public.client_interactions set summary = 'Telefonla görüşüldü, olumlu' where kind = 'call'$$);
select t.satir('üye başkasının görüşmesini düzeltemez', 0, $$
  update public.client_interactions set summary = 'x' where kind = 'meeting'$$);
select t.satir('üye kendine kurulan hatırlatmayı görür', 1, $$select 1 from public.reminders$$);
select t.satir('üye hatırlatmayı tamamlar', 1, $$update public.reminders set done_at = now()$$);

select t.satir('üye sayaç başlatır', 1, $$
  insert into public.task_timers (profile_id, task_id)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000a001')$$);
select t.reddedilmeli('ikinci sayaç başlatılamaz', $$
  insert into public.task_timers (profile_id, task_id)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000a001')$$);
select t.reddedilmeli('başkası adına sayaç başlatılamaz', $$
  insert into public.task_timers (profile_id, task_id)
  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000a001')$$);
select t.esit('sayaç durur, en az 1 dakika yazar', 1, $$
  select public.stop_task_timer((select id from public.task_timers where stopped_at is null))$$);
select t.satir('süre kaydı oluşur', 1, $$
  select 1 from public.time_entries where task_id = '00000000-0000-0000-0000-00000000a001' and minutes = 1
    and client_service_id = '00000000-0000-0000-0000-00000000c001'$$);
select t.satir('sayaç süre kaydına bağlanır', 1, $$
  select 1 from public.task_timers where stopped_at is not null and time_entry_id is not null$$);
select t.reddedilmeli('durmuş sayaç yeniden durdurulamaz', $$
  select public.stop_task_timer((select id from public.task_timers limit 1))$$);
select t.satir('durduktan sonra yeni sayaç başlar', 1, $$
  insert into public.task_timers (profile_id, task_id)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000a001')$$);

select t.satir('üye yorum yazar', 1, $$
  insert into public.task_comments (task_id, body) values ('00000000-0000-0000-0000-00000000a001', '@Ortak bakar mısın')$$);
select t.esit('bahsedilen kişiye bildirim düşer; kendine düşmez', 1, $$
  select public.notify_mentions((select id from public.task_comments limit 1),
    array['00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b5']::uuid[])$$);

-- Rolsüz, ekipte olmayan kişi
select t.giris('b6');
select t.satir('ilgisiz kişi görüşmeleri göremez', 0, $$select 1 from public.client_interactions$$);
select t.reddedilmeli('ilgisiz kişi görüşme ekleyemez', $$
  insert into public.client_interactions (client_id, occurred_on, summary)
  values ('00000000-0000-0000-0000-00000000d001', '2026-12-03', 'Deneme')$$);
select t.satir('ilgisiz kişi başkasının hatırlatmasını göremez', 0, $$select 1 from public.reminders$$);
select t.satir('ilgisiz kişi başkasının sayacını göremez', 0, $$select 1 from public.task_timers$$);
select t.reddedilmeli('göremediği göreve sayaç başlatamaz', $$
  insert into public.task_timers (profile_id, task_id)
  values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-00000000a001')$$);
select t.reddedilmeli('başkasının yorumu için bildirim gönderemez', $$
  select public.notify_mentions((select id from public.task_comments limit 1), array['00000000-0000-0000-0000-0000000000b1']::uuid[])$$);

-- Bildirim yerine ulaştı mı
select t.giris('b1');
select t.satir('ortak bahsetme bildirimini görür', 1, $$
  select 1 from public.notifications where title like '%bahsetti' and link = '/gorevler/00000000-0000-0000-0000-00000000a001'$$);

reset role;
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
