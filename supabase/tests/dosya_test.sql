-- Dosya deposu kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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

-- Kullanıcılar: b1 operasyon, b2 ekip üyesi, b3 rolsüz
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'op@test.local', '{"full_name": "Operasyon"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'uye@test.local', '{"full_name": "Üye"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'rolsuz@test.local', '{"full_name": "Rolsüz"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'operations'),
  ('00000000-0000-0000-0000-0000000000b2', 'member')
) as u (id, role_key) join public.roles r on r.key = u.role_key;
insert into public.clients (id, name) values ('00000000-0000-0000-0000-00000000d001', 'Acme');
insert into public.tasks (id, title, created_by) values
  ('00000000-0000-0000-0000-00000000a001', 'Operasyonun görevi', '00000000-0000-0000-0000-0000000000b1');

select t.satir('kova özeldir', 1, $$select 1 from storage.buckets where id = 'files' and not public$$);

set local role authenticated;

-- Rolsüz kullanıcı
select t.giris('b3');
select t.reddedilmeli('izinsiz kullanıcı depoya yükleyemez', $$
  insert into storage.objects (bucket_id, name) values ('files', 'clients/x/a.pdf')$$);

-- Operasyon
select t.giris('b1');
select t.reddedilmeli('başka kovaya yüklenemez', $$
  insert into storage.objects (bucket_id, name) values ('baska', 'a.pdf')$$);
select t.satir('müşteri dosyası depoya yüklenir', 1, $$
  insert into storage.objects (bucket_id, name) values ('files', 'clients/d001/a.pdf')$$);
select t.satir('kaydı olmayan nesne görünmez', 0, $$select 1 from storage.objects$$);
select t.satir('müşteri dosyasının kaydı yazılır', 1, $$
  insert into public.files (path, name, entity_table, entity_id)
  values ('clients/d001/a.pdf', 'a.pdf', 'clients', '00000000-0000-0000-0000-00000000d001')$$);
select t.satir('kaydı olan nesne görünür', 1, $$select 1 from storage.objects$$);
select t.satir('görev dosyası yüklenir', 1, $$
  insert into storage.objects (bucket_id, name) values ('files', 'tasks/a001/b.pdf')$$);
select t.satir('görev dosyasının kaydı yazılır', 1, $$
  insert into public.files (path, name, entity_table, entity_id)
  values ('tasks/a001/b.pdf', 'b.pdf', 'tasks', '00000000-0000-0000-0000-00000000a001')$$);
select t.reddedilmeli('depodan silinemez', $$
  with d as (delete from storage.objects returning 1) select 1 / (select count(*) from d)$$);
select t.satir('iki dosya da görünür', 2, $$select 1 from storage.objects$$);

-- Ekip üyesi: görevi göremez, müşteri dosyasını görür
select t.giris('b2');
select t.satir('üye yalnızca müşteri dosyasının kaydını görür', 1, $$select 1 from public.files$$);
select t.satir('üye göremediği görevin dosyasını depoda da göremez', 1, $$select 1 from storage.objects$$);
select t.reddedilmeli('üye göremediği göreve dosya bağlayamaz', $$
  insert into public.files (path, name, entity_table, entity_id)
  values ('tasks/a001/c.pdf', 'c.pdf', 'tasks', '00000000-0000-0000-0000-00000000a001')$$);

-- Arşivlenen dosya depoda da görünmez
select t.giris('b1');
select t.satir('dosya arşivlenir', 1, $$update public.files set archived_at = now() where name = 'a.pdf'$$);
select t.satir('arşivlenen dosyanın nesnesi görünmez', 1, $$select 1 from storage.objects$$);

-- Rolsüz kullanıcı hiçbir şey göremez
select t.giris('b3');
select t.satir('izinsiz kullanıcı dosya kaydı göremez', 0, $$select 1 from public.files$$);
select t.satir('izinsiz kullanıcı nesne göremez', 0, $$select 1 from storage.objects$$);

reset role;
select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
