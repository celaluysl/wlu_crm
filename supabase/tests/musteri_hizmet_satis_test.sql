-- Aşama 2 kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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
grant execute on all functions in schema t to anon, authenticated;

-- Kullanıcılar: b1 ortak, b2 yönetici, b3 satış, b4 muhasebe, b5 ekip üyesi
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'yonetici@test.local', '{"full_name": "Yönetici"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'satis@test.local', '{"full_name": "Satış"}'),
  ('00000000-0000-0000-0000-0000000000b4', 'muhasebe@test.local', '{"full_name": "Muhasebe"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'uye@test.local', '{"full_name": "Üye"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b2', 'manager'),
  ('00000000-0000-0000-0000-0000000000b3', 'sales'),
  ('00000000-0000-0000-0000-0000000000b4', 'accounting'),
  ('00000000-0000-0000-0000-0000000000b5', 'member')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

-- Sabit kimlikli deneme verisi (sunucu olarak)
insert into public.services (id, name) values
  ('00000000-0000-0000-0000-00000000c001', 'SEO'),
  ('00000000-0000-0000-0000-00000000c002', 'Sosyal medya');
insert into public.clients (id, name) values
  ('00000000-0000-0000-0000-00000000d001', 'Acme'),
  ('00000000-0000-0000-0000-00000000d002', 'Beta');
insert into public.client_services (id, client_id, service_id, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', current_date - 60, 'monthly'),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c002', current_date - 60, 'monthly'),
  ('00000000-0000-0000-0000-00000000e003', '00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', current_date - 90, 'monthly');
update public.client_services set end_date = current_date - 10 where id = '00000000-0000-0000-0000-00000000e003';
insert into public.client_contacts (client_id, full_name) values
  ('00000000-0000-0000-0000-00000000d001', 'Acme Yetkili'),
  ('00000000-0000-0000-0000-00000000d002', 'Beta Yetkili');

-- Genel denetimler
select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('anon hiçbir tabloya ve görünüme erişemez', 0, $$
  select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'PUBLIC')$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('görünümler okuyanın yetkisiyle çalışır', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and not coalesce(c.reloptions::text[] @> array['security_invoker=true'], false)$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);

-- KDV ayarı seçilmeden fiyat girilemez
select t.reddedilmeli('KDV ayarı seçilmeden faturalı fiyat girilemez', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind)
  values ('00000000-0000-0000-0000-00000000e001', current_date - 60, 1000, 'invoiced')$$);
update public.app_settings set value = 'false' where key = 'prices_include_vat';
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind) values
  ('00000000-0000-0000-0000-00000000e001', current_date - 60, 1000, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e001', current_date + 30, 1500, 'invoiced');
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate) values
  ('00000000-0000-0000-0000-00000000e002', current_date - 60, 700, 'uninvoiced', 0);
select t.satir('fiyat KDV biçimini ayardan alır', 2, $$
  select 1 from public.client_service_prices where account_kind = 'invoiced' and amount_includes_vat = false$$);
update public.app_settings set value = 'true' where key = 'prices_include_vat';
select t.satir('ayar değişince eski fiyat satırları değişmez', 2, $$
  select 1 from public.client_service_prices where account_kind = 'invoiced' and amount_includes_vat = false$$);
select t.reddedilmeli('faturasız fiyatta KDV olamaz', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate)
  values ('00000000-0000-0000-0000-00000000e002', current_date, 700, 'uninvoiced', 20)$$);
select t.reddedilmeli('aynı tarihe ikinci fiyat girilemez', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind)
  values ('00000000-0000-0000-0000-00000000e001', current_date - 60, 900, 'invoiced')$$);
select t.reddedilmeli('TL dışı para birimi şimdilik girilemez', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, currency, account_kind)
  values ('00000000-0000-0000-0000-00000000e001', current_date - 5, 900, 'USD', 'invoiced')$$);
-- KDV oranı: müşterinin özel oranı, yoksa katalogdaki oran; açıkça verilen oran hepsinden önce gelir
select t.satir('oran verilmeyen fiyat katalogdaki oranı alır', 2, $$
  select 1 from public.client_service_prices where account_kind = 'invoiced' and vat_rate = 20$$);
update public.clients set default_vat_rate = 10 where id = '00000000-0000-0000-0000-00000000d001';
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind)
values ('00000000-0000-0000-0000-00000000e001', current_date + 60, 1600, 'invoiced');
select t.satir('özel oranlı müşterinin yeni fiyatı müşterinin oranını alır', 1, $$
  select 1 from public.client_service_prices where amount = 1600 and vat_rate = 10$$);
select t.satir('müşterinin oranı değişince eski fiyat satırları değişmez', 2, $$
  select 1 from public.client_service_prices where account_kind = 'invoiced' and vat_rate = 20$$);
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate)
values ('00000000-0000-0000-0000-00000000e001', current_date + 90, 1700, 'invoiced', 1);
select t.satir('açıkça verilen oran korunur', 1, $$
  select 1 from public.client_service_prices where amount = 1700 and vat_rate = 1$$);
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind)
values ('00000000-0000-0000-0000-00000000e003', current_date - 90, 300, 'uninvoiced');
select t.satir('faturasız fiyat oran verilmeden sıfır KDV ile girer', 1, $$
  select 1 from public.client_service_prices where amount = 300 and vat_rate = 0$$);
-- Deneme satırları sonraki sayımları bozmasın diye (sunucu olarak) kaldırılır.
delete from public.client_service_prices where amount in (1600, 1700, 300);
update public.clients set default_vat_rate = null where id = '00000000-0000-0000-0000-00000000d001';
select t.reddedilmeli('KDV oranı 0-100 dışında olamaz', $$update public.clients set default_vat_rate = 120$$);
select t.satir('geçerli fiyat bugünkü tarihe göre seçilir', 1, $$
  select 1 from public.client_service_current_prices
  where client_service_id = '00000000-0000-0000-0000-00000000e001' and amount = 1000$$);

-- Durdurma ve durum
insert into public.client_service_pauses (client_service_id, paused_from, resumed_on) values
  ('00000000-0000-0000-0000-00000000e001', current_date - 40, current_date - 30);
select t.reddedilmeli('çakışan durdurma girilemez', $$
  insert into public.client_service_pauses (client_service_id, paused_from, resumed_on)
  values ('00000000-0000-0000-0000-00000000e001', current_date - 35, current_date - 20)$$);
select t.reddedilmeli('yeniden başlama durdurmadan önce olamaz', $$
  insert into public.client_service_pauses (client_service_id, paused_from, resumed_on)
  values ('00000000-0000-0000-0000-00000000e001', current_date - 5, current_date - 6)$$);
select t.satir('geçmiş durdurma hizmeti durdurulmuş göstermez', 1, $$
  select 1 from public.client_service_statuses where client_service_id = '00000000-0000-0000-0000-00000000e001' and status = 'active'$$);
insert into public.client_service_pauses (client_service_id, paused_from) values
  ('00000000-0000-0000-0000-00000000e001', current_date - 3);
select t.satir('açık durdurma hizmeti durdurulmuş gösterir', 1, $$
  select 1 from public.client_service_statuses where client_service_id = '00000000-0000-0000-0000-00000000e001' and status = 'paused'$$);
select t.satir('bitiş tarihi geçen hizmet bitmiş görünür', 1, $$
  select 1 from public.client_service_statuses where client_service_id = '00000000-0000-0000-0000-00000000e003' and status = 'ended'$$);
select t.reddedilmeli('özel dönem ay sayısı ister', $$
  insert into public.client_services (client_id, service_id, start_date, billing_period)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', current_date, 'custom')$$);

-- Ekip üyesi (b5): yalnızca atandığı hizmeti ve müşterisini görür, fiyat göremez
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b5"}', true);
set local role authenticated;
select t.satir('atanmamış üye müşteri göremez', 0, 'select 1 from public.clients');
select t.satir('atanmamış üye hizmet göremez', 0, 'select 1 from public.client_services');
select t.satir('üye kataloğu görür', 2, 'select 1 from public.services');
reset role;
insert into public.client_service_members (client_service_id, profile_id)
values ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000b5');
set local role authenticated;
select t.satir('üye atandığı hizmetin müşterisini görür', 1, $$select 1 from public.clients where name = 'Acme'$$);
select t.satir('üye başka müşteriyi göremez', 1, 'select 1 from public.clients');
select t.satir('üye yalnızca atandığı hizmeti görür', 1, 'select 1 from public.client_services');
select t.satir('üye müşterisinin yetkilisini görür', 1, 'select 1 from public.client_contacts');
select t.satir('üye hizmetin durumunu görür', 1, $$select 1 from public.client_service_statuses where status = 'paused'$$);
select t.satir('üye durdurma kaydını görür', 2, 'select 1 from public.client_service_pauses');
select t.satir('üye fiyat göremez', 0, 'select 1 from public.client_service_prices');
select t.satir('üye geçerli fiyat görünümünde de fiyat göremez', 0, 'select 1 from public.client_service_current_prices');
select t.satir('üye müşteri değiştiremez', 0, $$update public.clients set name = 'x'$$);
select t.reddedilmeli('üye müşteri ekleyemez', $$insert into public.clients (name) values ('x')$$);
select t.reddedilmeli('üye kendini başka hizmete ekleyemez', $$
  insert into public.client_service_members (client_service_id, profile_id)
  values ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-0000000000b5')$$);
select t.satir('üye lead göremez', 0, 'select 1 from public.leads');
select t.satir('üye teklif göremez', 0, 'select 1 from public.offers');
reset role;

-- Muhasebe (b4): müşteriyi ve faturalı fiyatı görür, yönetemez
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b4"}', true);
set local role authenticated;
select t.satir('muhasebe bütün müşterileri görür', 2, 'select 1 from public.clients');
select t.satir('muhasebe yalnızca faturalı fiyatları görür', 2, 'select 1 from public.client_service_prices');
select t.reddedilmeli('muhasebe fiyat giremez', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind)
  values ('00000000-0000-0000-0000-00000000e003', current_date, 100, 'invoiced')$$);
select t.reddedilmeli('muhasebe müşteri ekleyemez', $$insert into public.clients (name) values ('x')$$);
select t.reddedilmeli('muhasebe katalog değiştiremez', $$insert into public.services (name) values ('x')$$);
reset role;

-- Yönetici (b2): işlem kayıtlarını görür ama faturasız fiyatın kaydını göremez
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b2"}', true);
set local role authenticated;
select t.satir('yönetici faturalı fiyat kayıtlarını işlem kaydında görür', 2, $$
  select 1 from public.activity_logs where table_name = 'client_service_prices' and action = 'insert'
    and (new_data ->> 'amount')::numeric in (1000, 1500, 700)$$);
select t.satir('yönetici faturasız fiyatı göremez', 2, 'select 1 from public.client_service_prices');
select t.reddedilmeli('yönetici faturasız fiyat giremez', $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate)
  values ('00000000-0000-0000-0000-00000000e003', current_date, 100, 'uninvoiced', 0)$$);
select t.satir('yönetici katalog yönetir', 1, $$insert into public.services (name, is_hosting) values ('Hosting', true)$$);
select t.reddedilmeli('aynı adla ikinci müşteri türü olmaz', $$
  insert into public.client_types (name) values ('Kurumsal'), ('kurumsal')$$);
reset role;

-- Ortak (b1): faturasız dahil her şeyi görür
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b1"}', true);
set local role authenticated;
select t.satir('ortak faturasız fiyatı da görür', 3, 'select 1 from public.client_service_prices');
select t.satir('ortak faturasız fiyatın işlem kaydını da görür', 3, $$
  select 1 from public.activity_logs where table_name = 'client_service_prices' and action = 'insert'
    and (new_data ->> 'amount')::numeric in (1000, 1500, 700)$$);
select t.satir('ortak faturasız fiyat girer', 1, $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind, vat_rate)
  values ('00000000-0000-0000-0000-00000000e002', current_date + 10, 800, 'uninvoiced', 0)$$);
select t.reddedilmeli('ortak bile fiyat tutarını değiştiremez', $$update public.client_service_prices set amount = 1$$);
select t.reddedilmeli('ortak bile müşteri silemez', 'delete from public.clients');
reset role;

-- Satış (b3): lead -> teklif -> müşteri ve hizmet
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b3"}', true);
set local role authenticated;
select t.satir('satış yalnızca faturalı fiyatları görür', 2, 'select 1 from public.client_service_prices');
select t.satir('satış lead açar', 1, $$
  insert into public.leads (name, contact_name, email, stage_id, owner_id)
  select 'Gama Ltd', 'Gama Yetkili', 'g@gama.test', id, '00000000-0000-0000-0000-0000000000b3'
  from public.lead_stages where name = 'Yeni'$$);
select t.satir('satış görüşme kaydı ekler', 1, $$
  insert into public.lead_activities (lead_id, kind, body) values ((select id from public.leads where name = 'Gama Ltd'), 'call', 'İlk arama')$$);
select t.satir('satış teklif açar', 1, $$
  insert into public.offers (lead_id, title, owner_id)
  values ((select id from public.leads where name = 'Gama Ltd'), 'Gama teklifi', '00000000-0000-0000-0000-0000000000b3')$$);
select t.satir('teklif numarası önek-yıl-sıra biçimindedir', 1, $$
  select 1 from public.offers where number = 'TKL-' || extract(year from (now() at time zone 'Europe/Istanbul'))::int || '-0001'$$);
select t.reddedilmeli('teklif numarası elle verilemez', $$
  insert into public.offers (number, lead_id, title) values ('X-1', (select id from public.leads where name = 'Gama Ltd'), 'x')$$);
select t.reddedilmeli('lead ya da müşteri olmadan teklif olmaz', $$insert into public.offers (title) values ('x')$$);
select t.satir('satış sürüm açar', 1, $$
  insert into public.offer_revisions (offer_id) values ((select id from public.offers where title = 'Gama teklifi'))$$);
select t.reddedilmeli('kimlik istemciden verilemez', $$insert into public.leads (id, name, stage_id) select gen_random_uuid(), 'x', id from public.lead_stages limit 1$$);
select t.satir('ilk sürüm 1 numarayı alır', 1, $$select 1 from public.offer_revisions where revision_no = 1$$);
select t.satir('satış kalem ekler', 3, $$
  insert into public.offer_revision_items (revision_id, service_id, description, quantity, unit_amount, billing_period, sort_order) values
  ((select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), '00000000-0000-0000-0000-00000000c001', 'SEO aylık', 1, 5000, 'monthly', 1),
  ((select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), '00000000-0000-0000-0000-00000000c002', 'Sosyal medya', 2, 1500.50, 'monthly', 2),
  ((select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), null, 'Kurulum (tek sefer)', 1, 2000, 'one_time', 3)$$);
select t.satir('taslak sürümün kalemi silinebilir', 0, $$delete from public.offer_revision_items where description = 'yok'$$);
select t.satir('teklif taslak görünür', 1, $$select 1 from public.offer_statuses where status = 'draft'$$);
select t.reddedilmeli('gönderilmemiş sürüm kazanılamaz', $$
  select public.convert_offer((select id from public.offers where title = 'Gama teklifi'), (select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), current_date)$$);
select t.satir('satış sürümü gönderildi işaretler', 1, $$update public.offer_revisions set sent_at = now() where revision_no = 1$$);
select t.satir('teklif gönderildi görünür', 1, $$select 1 from public.offer_statuses where status = 'sent'$$);
select t.reddedilmeli('gönderilmiş sürüm değiştirilemez', $$update public.offer_revisions set notes = 'x' where revision_no = 1$$);
select t.reddedilmeli('gönderilmiş sürümün kalemi değiştirilemez', $$update public.offer_revision_items set unit_amount = 1$$);
select t.reddedilmeli('gönderilmiş sürümün kalemi silinemez', 'delete from public.offer_revision_items');
select t.reddedilmeli('gönderilmiş sürüme kalem eklenemez', $$
  insert into public.offer_revision_items (revision_id, description, unit_amount, billing_period)
  values ((select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), 'x', 1, 'one_time')$$);
select t.satir('yeni sürüm 2 numarayı alır', 1, $$
  with r as (insert into public.offer_revisions (offer_id) values ((select id from public.offers where title = 'Gama teklifi')) returning revision_no)
  select 1 from r where revision_no = 2$$);
select t.satir('teklif çevrilir: müşteri açılır, iki hizmet oluşur, bir kalem atlanır', 1, $$
  select 1 where public.convert_offer((select id from public.offers where title = 'Gama teklifi'), (select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), current_date)
    @> '{"client_created": true, "services_created": 2, "items_skipped": 1}'$$);
select t.satir('müşteri lead bilgisiyle açıldı', 1, $$select 1 from public.clients where name = 'Gama Ltd' and email = 'g@gama.test'$$);
select t.satir('yetkili müşteriye taşındı', 1, $$select 1 from public.client_contacts where full_name = 'Gama Yetkili' and is_primary$$);
select t.satir('hizmet fiyatı adet x birim tutardır', 1, $$
  select 1 from public.client_service_prices where amount = 3001.00 and account_kind = 'invoiced' and amount_includes_vat = true$$);
select t.satir('lead kazanıldı aşamasına geçti ve müşteriye bağlandı', 1, $$
  select 1 from public.leads l join public.lead_stages s on s.id = l.stage_id
  where l.id = (select id from public.leads where name = 'Gama Ltd') and s.outcome = 'won' and l.client_id is not null$$);
select t.satir('teklif kazanıldı görünür', 1, $$select 1 from public.offer_statuses where status = 'won'$$);
select t.reddedilmeli('sonuçlanmış teklif yeniden çevrilemez', $$
  select public.convert_offer((select id from public.offers where title = 'Gama teklifi'), (select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), current_date)$$);

-- Proforma: müşterisiz kesilebilir, kesinleşince değişmez
select t.satir('satış müşterisiz proforma açar', 1, $$
  insert into public.proformas (recipient_name) values ('Sokaktan Biri')$$);
select t.satir('proforma numarası kendi sayacından gelir', 1, $$select 1 from public.proformas where number like 'PRF-%-0001'$$);
select t.satir('satış proforma kalemi ekler', 1, $$
  insert into public.proforma_items (proforma_id, description, unit_amount) values ((select id from public.proformas where recipient_name = 'Sokaktan Biri'), 'Danışmanlık', 1000)$$);
select t.satir('satış proformayı kesinleştirir', 1, $$update public.proformas set issued_at = now()$$);
select t.reddedilmeli('kesinleşmiş proforma değiştirilemez', $$update public.proformas set recipient_name = 'x'$$);
select t.reddedilmeli('kesinleşmiş proformanın kalemi silinemez', 'delete from public.proforma_items');
reset role;

-- Çeviri yetkisi: teklifi gören ama müşteri yönetemeyen çeviremez (ekip üyesi teklifi hiç göremez)
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000b5"}', true);
set local role authenticated;
select t.reddedilmeli('üye teklif çeviremez', $$
  select public.convert_offer((select id from public.offers where title = 'Gama teklifi'), (select r.id from public.offer_revisions r join public.offers o on o.id = r.offer_id where o.title = 'Gama teklifi' and r.revision_no = 1), current_date)$$);
reset role;

select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
