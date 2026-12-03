-- Operasyon kurallarının testi: görev, görevli, yorum, kontrol listesi, tekrarlayan görev, rapor, süre.
-- Her şey tek işlemde çalışır ve sonunda geri alınır.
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


-- Kullanıcılar: b1 ortak, b3 satış, b5 ve b6 ekip üyesi, b7 operasyon
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'satis@test.local', '{"full_name": "Satış"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'uye@test.local', '{"full_name": "Üye"}'),
  ('00000000-0000-0000-0000-0000000000b6', 'uye2@test.local', '{"full_name": "Üye İki"}'),
  ('00000000-0000-0000-0000-0000000000b7', 'operasyon@test.local', '{"full_name": "Operasyon"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b3', 'sales'),
  ('00000000-0000-0000-0000-0000000000b5', 'member'),
  ('00000000-0000-0000-0000-0000000000b6', 'member'),
  ('00000000-0000-0000-0000-0000000000b7', 'operations')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

-- Deneme verisi (sunucu olarak): iki müşteri, iki hizmet; b5 yalnızca ilk hizmetin ekibinde
insert into public.services (id, name, default_vat_rate) values ('00000000-0000-0000-0000-00000000c001', 'SEO', 20);
insert into public.clients (id, name) values
  ('00000000-0000-0000-0000-00000000d001', 'Acme'), ('00000000-0000-0000-0000-00000000d002', 'Beta');
insert into public.client_services (id, client_id, service_id, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly'),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly');
insert into public.client_service_members (client_service_id, profile_id)
values ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000b5');

select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);

-- ---------------------------------------------------------------------------
-- Ortak: her şeyi yönetir
-- ---------------------------------------------------------------------------
select t.giris('b1');
set local role authenticated;

select t.satir('etiket eklenir', 1, $$insert into public.labels (name, color) values ('Acil', 'rose')$$);
select t.reddedilmeli('aynı adla ikinci etiket olmaz', $$insert into public.labels (name) values ('acil')$$);
select t.reddedilmeli('görev kimliği istemciden verilemez', $$
  insert into public.tasks (id, title) values ('00000000-0000-0000-0000-00000000a001', 'Kimlikli')$$);
select t.satir('iki hizmete görev açılır', 2, $$
  insert into public.tasks (title, client_service_id, due_date) values
    ('Acme içerik', '00000000-0000-0000-0000-00000000e001', '2026-03-10'),
    ('Beta içerik', '00000000-0000-0000-0000-00000000e002', '2026-03-12')$$);
select t.satir('müşteri hizmetten alınır', 1, $$
  select 1 from public.tasks where title = 'Acme içerik' and client_id = '00000000-0000-0000-0000-00000000d001'$$);
select t.reddedilmeli('geçersiz durum yazılamaz', $$update public.tasks set status = 'bitti' where title = 'Acme içerik'$$);
select t.satir('görev biter', 1, $$update public.tasks set status = 'done' where title = 'Beta içerik'$$);
select t.satir('bitiş zamanı kendiliğinden yazılır', 1, $$
  select 1 from public.tasks where title = 'Beta içerik' and completed_at is not null$$);
select t.satir('görev yeniden açılır', 1, $$update public.tasks set status = 'todo' where title = 'Beta içerik'$$);
select t.satir('yeniden açılınca bitiş zamanı silinir', 1, $$
  select 1 from public.tasks where title = 'Beta içerik' and completed_at is null$$);
select t.reddedilmeli('ortak bile görev silemez', $$delete from public.tasks where title = 'Beta içerik'$$);
select t.satir('Beta görevine ikinci üye görevli yazılır', 1, $$
  insert into public.task_assignees (task_id, profile_id)
  select id, '00000000-0000-0000-0000-0000000000b6' from public.tasks where title = 'Beta içerik'$$);
select t.reddedilmeli('aynı kişi iki kez görevli olamaz', $$
  insert into public.task_assignees (task_id, profile_id)
  select id, '00000000-0000-0000-0000-0000000000b6' from public.tasks where title = 'Beta içerik'$$);
select t.satir('kontrol listesi eklenir', 2, $$
  insert into public.task_checklist_items (task_id, title, position)
  select id, x.title, x.pos from public.tasks, (values ('Taslak', 1), ('Yayın', 2)) as x (title, pos)
  where tasks.title = 'Acme içerik'$$);
select t.satir('etiket göreve takılır', 1, $$
  insert into public.task_labels (task_id, label_id)
  select t.id, l.id from public.tasks t, public.labels l where t.title = 'Acme içerik'$$);

-- Tekrarlayan görev
select t.satir('tekrarlayan görev şablonu eklenir', 2, $$
  insert into public.recurring_task_templates (title, client_service_id, day_of_month, priority) values
    ('Aylık rapor hazırla', '00000000-0000-0000-0000-00000000e001', 5, 'high'),
    ('Genel yedek kontrolü', null, 1, 'normal')$$);
select t.satir('şablona görevli yazılır', 1, $$
  insert into public.recurring_task_template_assignees (template_id, profile_id)
  select id, '00000000-0000-0000-0000-0000000000b5' from public.recurring_task_templates where title = 'Aylık rapor hazırla'$$);
select t.esit('Mart görevleri üretilir', 2, $$select (public.generate_recurring_tasks('2026-03-15') ->> 'created')::numeric$$);
select t.esit('ikinci çalıştırma yeni görev üretmez', 0, $$select (public.generate_recurring_tasks('2026-03-01') ->> 'created')::numeric$$);
select t.satir('üretilen görev şablonun gününü, önceliğini ve müşterisini alır', 1, $$
  select 1 from public.tasks where title = 'Aylık rapor hazırla' and due_date = '2026-03-05' and priority = 'high'
    and client_id = '00000000-0000-0000-0000-00000000d001' and period_month = '2026-03-01'$$);
select t.satir('üretilen görevin görevlisi şablondan gelir', 1, $$
  select 1 from public.task_assignees a join public.tasks t on t.id = a.task_id
  where t.title = 'Aylık rapor hazırla' and a.profile_id = '00000000-0000-0000-0000-0000000000b5'$$);
select t.esit('Nisan görevleri ayrıca üretilir', 2, $$select (public.generate_recurring_tasks('2026-04-01') ->> 'created')::numeric$$);
select t.satir('şablon arşivlenir', 1, $$
  update public.recurring_task_templates set archived_at = now() where title = 'Genel yedek kontrolü'$$);
select t.esit('arşivlenen şablon görev üretmez', 1, $$select (public.generate_recurring_tasks('2026-05-01') ->> 'created')::numeric$$);

-- Rapor
select t.satir('rapor kaydı açılır', 2, $$
  insert into public.reports (client_service_id, period_month) values
    ('00000000-0000-0000-0000-00000000e001', '2026-03-01'), ('00000000-0000-0000-0000-00000000e002', '2026-03-01')$$);
select t.reddedilmeli('aynı hizmete aynı ay ikinci rapor açılamaz', $$
  insert into public.reports (client_service_id, period_month) values ('00000000-0000-0000-0000-00000000e001', '2026-03-01')$$);
select t.satir('rapor gönderildi işaretlenir', 1, $$
  update public.reports set status = 'sent' where client_service_id = '00000000-0000-0000-0000-00000000e002'$$);
select t.satir('gönderim tarihi kendiliğinden yazılır', 1, $$
  select 1 from public.reports where client_service_id = '00000000-0000-0000-0000-00000000e002' and sent_at is not null$$);

-- ---------------------------------------------------------------------------
-- Ekip üyesi (b5): yalnızca kendi hizmetinin, kendine verilen ve kendi açtığı görevleri görür
-- ---------------------------------------------------------------------------
select t.giris('b5');
set local role authenticated;
select t.satir('üye kendi hizmetinin görevlerini görür', 4, $$
  select 1 from public.tasks where client_service_id = '00000000-0000-0000-0000-00000000e001'$$);
select t.satir('üye başka hizmetin görevini göremez', 0, $$
  select 1 from public.tasks where client_service_id = '00000000-0000-0000-0000-00000000e002'$$);
select t.satir('üye hiçbir hizmete bağlı olmayan başkasının görevini göremez', 0, $$
  select 1 from public.tasks where client_service_id is null$$);
select t.satir('üye başka görevin görevlisini göremez', 0, $$
  select 1 from public.task_assignees where profile_id = '00000000-0000-0000-0000-0000000000b6'$$);
select t.satir('üye kendi hizmetinin kontrol listesini görür', 2, $$select 1 from public.task_checklist_items$$);
select t.satir('üye kontrol listesini işaretler', 1, $$
  update public.task_checklist_items set is_done = true where title = 'Taslak'$$);
select t.satir('üye kendi hizmetinin görevinin durumunu değiştirir', 1, $$
  update public.tasks set status = 'in_progress' where title = 'Acme içerik'$$);
select t.satir('üye başka hizmetin görevini değiştiremez', 0, $$
  update public.tasks set status = 'done' where title = 'Beta içerik'$$);
select t.reddedilmeli('üye görevi ekibinde olmadığı hizmete taşıyamaz', $$
  update public.tasks set client_service_id = '00000000-0000-0000-0000-00000000e002' where title = 'Acme içerik'$$);
select t.satir('üye kendi hizmetine görev açar', 1, $$
  insert into public.tasks (title, client_service_id) values ('Üyenin görevi', '00000000-0000-0000-0000-00000000e001')$$);
select t.reddedilmeli('üye başka hizmete görev açamaz', $$
  insert into public.tasks (title, client_service_id) values ('Yetkisiz', '00000000-0000-0000-0000-00000000e002')$$);
select t.reddedilmeli('üye yalnızca müşteriye bağlı görev açamaz', $$
  insert into public.tasks (title, client_id) values ('Yetkisiz', '00000000-0000-0000-0000-00000000d002')$$);
select t.satir('üye kişisel görev açar', 1, $$insert into public.tasks (title) values ('Kişisel not')$$);
select t.satir('üye yorum yazar', 1, $$
  insert into public.task_comments (task_id, body) select id, 'Taslak hazır' from public.tasks where title = 'Acme içerik'$$);
select t.reddedilmeli('üye başka hizmetin görevine yorum yazamaz', $$
  insert into public.task_comments (task_id, body)
  values ((select id from public.tasks where title = 'Beta içerik'), 'Sızma')$$);
select t.reddedilmeli('yorum sonradan değiştirilemez', $$update public.task_comments set body = 'Değişti'$$);
select t.reddedilmeli('üye etiket açamaz', $$insert into public.labels (name) values ('Üye etiketi')$$);
select t.reddedilmeli('üye tekrarlayan görev üretemez', $$select public.generate_recurring_tasks('2026-06-01')$$);
select t.satir('üye şablonları göremez', 0, $$select 1 from public.recurring_task_templates$$);
select t.satir('üye kendi hizmetinin raporunu görür', 1, $$select 1 from public.reports$$);
select t.satir('üye kendi hizmetinin raporunu günceller', 1, $$
  update public.reports set status = 'in_progress' where client_service_id = '00000000-0000-0000-0000-00000000e001'$$);
select t.reddedilmeli('üye başka hizmete rapor açamaz', $$
  insert into public.reports (client_service_id, period_month) values ('00000000-0000-0000-0000-00000000e002', '2026-04-01')$$);
select t.satir('üye süre yazar', 1, $$
  insert into public.time_entries (profile_id, task_id, entry_date, minutes)
  select '00000000-0000-0000-0000-0000000000b5', id, '2026-03-10', 90 from public.tasks where title = 'Acme içerik'$$);
select t.satir('süre kaydı hizmeti görevden alır', 1, $$
  select 1 from public.time_entries where client_service_id = '00000000-0000-0000-0000-00000000e001'$$);
select t.reddedilmeli('üye başkası adına süre yazamaz', $$
  insert into public.time_entries (profile_id, task_id, entry_date, minutes)
  select '00000000-0000-0000-0000-0000000000b6', id, '2026-03-10', 30 from public.tasks where title = 'Acme içerik'$$);
select t.reddedilmeli('üye göremediği göreve süre yazamaz', $$
  insert into public.time_entries (profile_id, task_id, entry_date, minutes)
  values ('00000000-0000-0000-0000-0000000000b5', (select id from public.tasks where title = 'Beta içerik'), '2026-03-10', 30)$$);
select t.reddedilmeli('üye ekibinde olmadığı hizmete süre yazamaz', $$
  insert into public.time_entries (profile_id, client_service_id, entry_date, minutes)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000e002', '2026-03-10', 30)$$);
select t.reddedilmeli('bir günden uzun süre yazılamaz', $$
  insert into public.time_entries (profile_id, client_service_id, entry_date, minutes)
  values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-00000000e001', '2026-03-10', 2000)$$);
select t.satir('üyeye görev verildiğinde bildirim düşer', 3, $$
  select 1 from public.notifications where profile_id = '00000000-0000-0000-0000-0000000000b5' and entity_table = 'tasks'$$);

-- ---------------------------------------------------------------------------
-- İkinci üye (b6): hizmet ekibinde değil, yalnızca görevli olduğu görevi görür
-- ---------------------------------------------------------------------------
select t.giris('b6');
set local role authenticated;
select t.satir('görevli kendine verilen görevi görür', 1, $$select 1 from public.tasks$$);
select t.satir('görevli görevin durumunu değiştirir', 1, $$
  update public.tasks set status = 'review' where title = 'Beta içerik'$$);
select t.satir('görevli yorum yazar', 1, $$
  insert into public.task_comments (task_id, body) select id, 'Kontrole hazır' from public.tasks$$);
select t.satir('görevli başkasının süre kaydını göremez', 0, $$select 1 from public.time_entries$$);
select t.satir('görevli raporları göremez', 0, $$select 1 from public.reports$$);
select t.satir('görevli başkasının kişisel görevini göremez', 0, $$select 1 from public.tasks where title = 'Kişisel not'$$);

-- ---------------------------------------------------------------------------
-- Satış (b3): görev izni yok; yalnızca kendi açtığını görür
-- ---------------------------------------------------------------------------
select t.giris('b3');
set local role authenticated;
select t.satir('satış başkalarının görevlerini göremez', 0, $$select 1 from public.tasks$$);
select t.satir('satış kişisel görev açar ve görür', 1, $$insert into public.tasks (title) values ('Satış notu') returning id$$);
select t.reddedilmeli('satış hizmete görev açamaz', $$
  insert into public.tasks (title, client_service_id) values ('Yetkisiz', '00000000-0000-0000-0000-00000000e001')$$);

-- ---------------------------------------------------------------------------
-- Operasyon (b7): bütün görevleri görür ve yönetir
-- ---------------------------------------------------------------------------
select t.giris('b7');
set local role authenticated;
select t.satir('operasyon bütün görevleri görür', 10, $$select 1 from public.tasks$$);
select t.satir('operasyon her görevi değiştirir', 1, $$update public.tasks set priority = 'urgent' where title = 'Beta içerik'$$);
select t.satir('operasyon görevi başka hizmete taşır', 1, $$
  update public.tasks set client_service_id = '00000000-0000-0000-0000-00000000e002' where title = 'Üyenin görevi'$$);
select t.satir('taşınan görevin müşterisi de değişir', 1, $$
  select 1 from public.tasks where title = 'Üyenin görevi' and client_id = '00000000-0000-0000-0000-00000000d002'$$);
select t.satir('operasyon bütün süre kayıtlarını görür', 1, $$select 1 from public.time_entries$$);
select t.satir('operasyon görevi arşivler', 1, $$update public.tasks set archived_at = now() where title = 'Kişisel not'$$);
select t.satir('operasyon para kayıtlarını göremez', 0, $$select 1 from public.accounts$$);

reset role;
select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
