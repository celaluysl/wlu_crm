-- Aşama 1 kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
-- Bir beklenti tutmazsa betik hata ile durur.
begin;

create schema t;
grant usage on schema t to anon, authenticated;

-- Verilen SQL hata vermeli.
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

-- Verilen SQL tam p_beklenen satır döndürmeli ya da etkilemeli.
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

-- Kullanıcılar: a1 ortak, a2 yönetici, a3 ekip üyesi, a4 kapatılacak üye
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'ortak@test.local', '{"full_name": "Ortak Bir"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'yonetici@test.local', '{"full_name": "Yönetici"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'uye@test.local', '{"full_name": "Üye"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'kapali@test.local', null);

select t.satir('auth.users kaydı profil açar', 4, 'select 1 from public.profiles');
select t.satir('profil adı davet bilgisinden gelir', 1, $$select 1 from public.profiles where full_name = 'Ortak Bir' and email = 'ortak@test.local'$$);

insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000a1', 'partner'),
  ('00000000-0000-0000-0000-0000000000a2', 'manager'),
  ('00000000-0000-0000-0000-0000000000a3', 'member'),
  ('00000000-0000-0000-0000-0000000000a4', 'member')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a4';
insert into public.notifications (profile_id, title) values
  ('00000000-0000-0000-0000-0000000000a1', 'ortağa'),
  ('00000000-0000-0000-0000-0000000000a3', 'üyeye');
insert into public.files (path, name, entity_table, entity_id, required_permission) values
  ('a/acik.pdf', 'acik.pdf', 'profiles', '00000000-0000-0000-0000-0000000000a1', null),
  ('a/gizli.pdf', 'gizli.pdf', 'profiles', '00000000-0000-0000-0000-0000000000a1', 'roles.manage');

select t.satir('e-posta değişince profil güncellenir', 1, $$
  with u as (update auth.users set email = 'yeni@test.local' where id = '00000000-0000-0000-0000-0000000000a4' returning id)
  select 1 from u$$);
select t.satir('e-posta profilde', 1, $$select 1 from public.profiles where email = 'yeni@test.local'$$);

-- Genel denetimler
select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('anon hiçbir tabloya erişemez', 0, $$
  select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'PUBLIC')$$);
select t.satir('authenticated yalnızca izin verilen fonksiyonları çağırabilir', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'execute')
    and n.nspname || '.' || p.proname not in (
      'private.is_active_user', 'private.has_permission', 'private.is_service_member',
      'private.is_client_member', 'public.convert_offer',
      'public.generate_receivables', 'public.convert_receivable_kind',
      'private.account_balance', 'public.generate_vendor_accruals', 'public.generate_payroll',
      'public.preview_period_close', 'public.close_period', 'public.reopen_period', 'public.set_partner_shares',
      'private.can_view_task', 'private.can_edit_task', 'public.generate_recurring_tasks',
      'public.stop_task_timer', 'public.notify_mentions', 'public.reveal_credential')$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz (delete hariç)', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);

select t.satir('belge sayacı 1 verir', 1, $$select 1 where private.next_document_number('offer', 2026) = 1$$);
select t.satir('belge sayacı 2 verir', 1, $$select 1 where private.next_document_number('offer', 2026) = 2$$);
select t.satir('yeni yıl 1 ile başlar', 1, $$select 1 where private.next_document_number('offer', 2027) = 1$$);

select t.reddedilmeli('işlem kaydı değiştirilemez (sunucu bile)', $$update public.activity_logs set action = 'delete'$$);
select t.reddedilmeli('işlem kaydı silinemez (sunucu bile)', $$delete from public.activity_logs$$);
select t.reddedilmeli('işlem kaydı boşaltılamaz', $$truncate public.activity_logs$$);
select t.reddedilmeli('sistem rolü arşivlenemez', $$update public.roles set archived_at = now() where key = 'member'$$);

-- anon
set local role anon;
select t.reddedilmeli('anon profilleri okuyamaz', 'select 1 from public.profiles');
select t.reddedilmeli('anon yetki fonksiyonunu çağıramaz', $$select private.has_permission('team.manage')$$);
reset role;

-- Ekip üyesi (a3)
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select t.satir('üye ekibi görür', 4, 'select 1 from public.profiles');
select t.satir('üye kendi adını değiştirir', 1, $$update public.profiles set full_name = 'Üye Yeni' where id = '00000000-0000-0000-0000-0000000000a3'$$);
select t.satir('üye başkasının adını değiştiremez', 0, $$update public.profiles set full_name = 'x' where id = '00000000-0000-0000-0000-0000000000a1'$$);
select t.reddedilmeli('üye kendi hesap durumunu değiştiremez', $$update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a3'$$);
select t.reddedilmeli('üye e-posta sütununu yazamaz', $$update public.profiles set email = 'x@x' where id = '00000000-0000-0000-0000-0000000000a3'$$);
select t.reddedilmeli('üye kendine rol veremez', $$
  insert into public.profile_roles (profile_id, role_id)
  select '00000000-0000-0000-0000-0000000000a3', id from public.roles where key = 'partner'$$);
select t.reddedilmeli('üye başkasına rol veremez', $$
  insert into public.profile_roles (profile_id, role_id)
  select '00000000-0000-0000-0000-0000000000a2', id from public.roles where key = 'partner'$$);
select t.satir('üye rol silemez', 0, 'delete from public.profile_roles');
select t.reddedilmeli('üye role izin ekleyemez', $$
  insert into public.role_permissions (role_id, permission_id)
  select r.id, p.id from public.roles r, public.permissions p where r.key = 'member' and p.key = 'roles.manage'$$);
select t.reddedilmeli('üye rol açamaz', $$insert into public.roles (key, name) values ('hile', 'Hile')$$);
select t.reddedilmeli('üye izin anahtarı ekleyemez', $$insert into public.permissions (key, section, description) values ('a.b', 'x', 'x')$$);
select t.reddedilmeli('üye profil silemez', 'delete from public.profiles');
select t.satir('üye işlem kayıtlarını göremez', 0, 'select 1 from public.activity_logs');
select t.satir('üye yalnızca kendi bildirimini görür', 1, 'select 1 from public.notifications');
select t.satir('üye bildirimini okundu işaretler', 1, 'update public.notifications set read_at = now()');
select t.reddedilmeli('üye bildirim başlığını değiştiremez', $$update public.notifications set title = 'x'$$);
select t.reddedilmeli('üye bildirim yazamaz', $$insert into public.notifications (profile_id, title) values ('00000000-0000-0000-0000-0000000000a1', 'x')$$);
select t.satir('üye ayarları okur', 3, 'select 1 from public.app_settings');
select t.satir('üye ayar değiştiremez', 0, $$update public.app_settings set value = 'true' where key = 'prices_include_vat'$$);
select t.satir('üye izin isteyen dosyayı göremez', 1, 'select 1 from public.files');
select t.reddedilmeli('üye sahip olmadığı izinle dosya ekleyemez', $$
  insert into public.files (path, name, entity_table, entity_id, required_permission)
  values ('a/x.pdf', 'x', 'profiles', '00000000-0000-0000-0000-0000000000a3', 'roles.manage')$$);
select t.satir('üye dosya ekler', 1, $$
  insert into public.files (path, name, entity_table, entity_id)
  values ('a/uye.pdf', 'uye.pdf', 'profiles', '00000000-0000-0000-0000-0000000000a3')$$);
select t.satir('created_by istemciden bağımsız yazılır', 1, $$
  select 1 from public.files where path = 'a/uye.pdf' and created_by = '00000000-0000-0000-0000-0000000000a3'$$);
select t.reddedilmeli('üye dosya silemez', 'delete from public.files');
select t.satir('üye otomatik iş kayıtlarını göremez', 0, 'select 1 from public.cron_runs');
select t.reddedilmeli('üye belge sayacını çağıramaz', $$select private.next_document_number('offer', 2026)$$);
select t.reddedilmeli('üye ortak ekleyemez', $$insert into public.partners (profile_id) values ('00000000-0000-0000-0000-0000000000a3')$$);
reset role;

-- Yönetici (a2)
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select t.satir('yönetici başkasının adını değiştirir', 1, $$update public.profiles set full_name = 'Üye Son' where id = '00000000-0000-0000-0000-0000000000a3'$$);
select t.satir('yönetici hesabı yeniden açar', 1, $$update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a4'$$);
select t.satir('yönetici hesabı kapatır', 1, $$update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a4'$$);
select t.reddedilmeli('yönetici kendi hesabını kapatamaz', $$update public.profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000a2'$$);
select t.reddedilmeli('yönetici rol veremez (ayrı izin)', $$
  insert into public.profile_roles (profile_id, role_id)
  select '00000000-0000-0000-0000-0000000000a3', id from public.roles where key = 'manager'$$);
select t.satir('yönetici işlem kayıtlarını görür', 1, $$select 1 from public.activity_logs where table_name = 'profiles' and action = 'update' and new_data ->> 'full_name' = 'Üye Son' and actor_id = '00000000-0000-0000-0000-0000000000a2'$$);
select t.reddedilmeli('yönetici işlem kaydı yazamaz', $$insert into public.activity_logs (action, table_name, record_id) values ('insert', 'x', gen_random_uuid())$$);
select t.satir('yönetici ayar değiştirir', 1, $$update public.app_settings set value = 'false' where key = 'prices_include_vat'$$);
select t.reddedilmeli('yönetici ayar anahtarını değiştiremez', $$update public.app_settings set key = 'x' where key = 'company'$$);
select t.satir('yönetici dosya kategorisi ekler', 1, $$insert into public.file_categories (name) values ('Sözleşme')$$);
select t.reddedilmeli('aynı adla ikinci kategori olmaz', $$insert into public.file_categories (name) values ('sözleşme')$$);
reset role;

-- Ortak (a1)
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
select t.satir('ortak başkasına rol verir', 1, $$
  insert into public.profile_roles (profile_id, role_id)
  select '00000000-0000-0000-0000-0000000000a3', id from public.roles where key = 'sales'$$);
select t.reddedilmeli('ortak kendine rol veremez', $$
  insert into public.profile_roles (profile_id, role_id)
  select '00000000-0000-0000-0000-0000000000a1', id from public.roles where key = 'sales'$$);
select t.satir('ortak kendi rolünü silemez', 0, $$delete from public.profile_roles where profile_id = '00000000-0000-0000-0000-0000000000a1'$$);
select t.satir('ortak başkasının rolünü siler', 1, $$
  delete from public.profile_roles where profile_id = '00000000-0000-0000-0000-0000000000a3'
  and role_id = (select id from public.roles where key = 'sales')$$);
select t.satir('rol silme işlem kaydına düşer', 1, $$select 1 from public.activity_logs where table_name = 'profile_roles' and action = 'delete'$$);
select t.satir('ortak rol açar', 1, $$insert into public.roles (key, name) values ('stajyer', 'Stajyer')$$);
select t.reddedilmeli('ortak sistem rolü açamaz', $$insert into public.roles (key, name, is_system) values ('x', 'X', true)$$);
select t.reddedilmeli('ortak rol anahtarını değiştiremez', $$update public.roles set key = 'y' where key = 'stajyer'$$);
select t.satir('ortak izin isteyen dosyayı görür', 3, 'select 1 from public.files');
select t.satir('ortak ortak kaydı ekler', 1, $$insert into public.partners (profile_id) values ('00000000-0000-0000-0000-0000000000a1')$$);
select t.reddedilmeli('ortak bile profil silemez', 'delete from public.profiles');
reset role;

-- Kapatılmış hesap (a4): oturumu açık kalsa da hiçbir şey göremez
select set_config('request.jwt.claims', '{"sub": "00000000-0000-0000-0000-0000000000a4"}', true);
set local role authenticated;
select t.satir('kapalı hesap ekibi göremez', 0, 'select 1 from public.profiles');
select t.satir('kapalı hesap ayarları göremez', 0, 'select 1 from public.app_settings');
select t.satir('kapalı hesap dosya göremez', 0, 'select 1 from public.files');
select t.satir('kapalı hesap kendini açamaz', 0, $$update public.profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000a4'$$);
select t.reddedilmeli('kapalı hesap dosya ekleyemez', $$
  insert into public.files (path, name, entity_table, entity_id)
  values ('a/k.pdf', 'k', 'profiles', '00000000-0000-0000-0000-0000000000a4')$$);
reset role;

select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
