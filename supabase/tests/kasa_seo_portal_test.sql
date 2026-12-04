-- Şifre kasası, SEO takibi, site denetimi, içerik taslağı ve müşteri portalı kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

-- Kullanıcılar: b1 ortak, b3 satış (müşteri görür, kasa izni yok), b5 hizmet ekibinde rolsüz üye, b6 ilgisiz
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

insert into public.clients (id, name) values
  ('00000000-0000-0000-0000-00000000d001', 'Acme'),
  ('00000000-0000-0000-0000-00000000d002', 'Başka');
insert into public.services (id, name, default_vat_rate) values ('00000000-0000-0000-0000-00000000e001', 'SEO', 20);
insert into public.client_services (id, client_id, service_id, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', '2026-01-01', 'monthly'),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000e001', '2026-01-01', 'monthly');
insert into public.client_service_members (client_service_id, profile_id) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b5');
insert into public.reports (client_service_id, period_month, status, sent_at, link) values
  ('00000000-0000-0000-0000-00000000c001', '2026-11-01', 'sent', '2026-12-02', 'https://ornek.test/rapor'),
  ('00000000-0000-0000-0000-00000000c001', '2026-12-01', 'pending', null, null),
  ('00000000-0000-0000-0000-00000000c002', '2026-11-01', 'sent', '2026-12-02', 'https://ornek.test/baska');
insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount, vat_rate, description) values
  ('00000000-0000-0000-0000-00000000d001', '2026-11-01', '2026-11-10', 'invoiced', 1000, 20, 'SEO · 11.2026'),
  ('00000000-0000-0000-0000-00000000d001', '2026-11-01', '2026-11-10', 'uninvoiced', 500, 0, 'Elden'),
  ('00000000-0000-0000-0000-00000000d002', '2026-11-01', '2026-11-10', 'invoiced', 700, 20, 'Başka müşteri');

select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);
select t.satir('portal fonksiyonunu oturum açan kullanıcı çağıramaz', 0, $$
  select 1 where has_function_privilege('authenticated', 'public.portal_view(text)', 'execute')$$);
select t.satir('şifreli metin sütunu okunamaz', 0, $$
  select 1 where has_column_privilege('authenticated', 'public.client_credentials', 'secret_cipher', 'select')$$);
select t.satir('bağlantı özeti sütunu okunamaz', 0, $$
  select 1 where has_column_privilege('authenticated', 'public.portal_links', 'token_hash', 'select')$$);

-- Ortak: şifre kasası
select t.giris('b1');
set local role authenticated;
select t.satir('ortak şifre ekler', 1, $$
  insert into public.client_credentials (client_id, kind, title, url, username, secret_cipher)
  values ('00000000-0000-0000-0000-00000000d001', 'site', 'WordPress', 'https://acme.test/wp-admin', 'admin', 'v1:aaa:bbb:ccc')$$);
select t.reddedilmeli('şifrelenmemiş metin reddedilir', $$
  insert into public.client_credentials (client_id, title, secret_cipher)
  values ('00000000-0000-0000-0000-00000000d001', 'Düz', 'parola123')$$);
select t.reddedilmeli('şifreli metin doğrudan okunamaz', $$select secret_cipher from public.client_credentials$$);
select t.satir('ortak kaydı görür', 1, $$select id, title, username from public.client_credentials$$);
select t.satir('ortak şifreyi açar', 1, $$
  select 1 where public.reveal_credential((select id from public.client_credentials limit 1)) = 'v1:aaa:bbb:ccc'$$);
select t.satir('bakış kaydedilir', 1, $$
  select 1 from public.credential_access_logs where profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.reddedilmeli('bakış kaydı elle yazılamaz', $$
  insert into public.credential_access_logs (credential_id, profile_id)
  select id, '00000000-0000-0000-0000-0000000000b1' from public.client_credentials$$);

-- Ortak: SEO
select t.satir('ortak anahtar kelime ekler', 1, $$
  insert into public.seo_keywords (client_service_id, keyword, target_url)
  values ('00000000-0000-0000-0000-00000000c001', 'ambar kiralama', 'https://acme.test/ambar')$$);
select t.reddedilmeli('aynı kelime ikinci kez eklenemez', $$
  insert into public.seo_keywords (client_service_id, keyword) values ('00000000-0000-0000-0000-00000000c001', 'Ambar Kiralama')$$);
select t.satir('ortak sıra yazar', 1, $$
  insert into public.seo_rankings (keyword_id, checked_on, position) select id, '2026-12-01', 7 from public.seo_keywords$$);
select t.reddedilmeli('aynı güne ikinci ölçüm yazılamaz', $$
  insert into public.seo_rankings (keyword_id, checked_on, position) select id, '2026-12-01', 5 from public.seo_keywords$$);
select t.reddedilmeli('101. sıra reddedilir', $$
  insert into public.seo_rankings (keyword_id, checked_on, position) select id, '2026-12-02', 101 from public.seo_keywords$$);
select t.satir('ortak backlink ekler', 1, $$
  insert into public.seo_backlinks (client_service_id, source_url, target_url, anchor)
  values ('00000000-0000-0000-0000-00000000c001', 'https://haber.test/yazi', 'https://acme.test', 'ambar')$$);

-- Ortak: denetim, taslak, portal
select t.satir('ortak denetim kaydeder', 1, $$
  insert into public.site_audits (client_id, url, pages_checked, score, issues)
  values ('00000000-0000-0000-0000-00000000d001', 'https://acme.test', 3, 80, '[{"code": "title_missing"}]')$$);
select t.satir('denetim sonucu sonradan değiştirilemez', 0, $$
  select 1 where has_column_privilege('authenticated', 'public.site_audits', 'score', 'update')$$);
select t.satir('ortak yapay zekâ taslağı kaydeder', 1, $$
  insert into public.content_drafts (client_id, kind, topic, body, model, input_tokens, output_tokens)
  values ('00000000-0000-0000-0000-00000000d001', 'blog', 'Ambar seçimi', 'Metin', 'model-x', 100, 400)$$);
select t.satir('ortak portal bağlantısı açar', 1, $$
  insert into public.portal_links (client_id, label, token_hash, show_finance, expires_at)
  values ('00000000-0000-0000-0000-00000000d001', 'Ali Bey', encode(sha256(convert_to('acme-portal-anahtari-0123456789abcdef', 'UTF8')), 'hex'), true, now() + interval '30 days')$$);
select t.satir('ortak ikinci bağlantıyı parasız açar', 1, $$
  insert into public.portal_links (client_id, token_hash, expires_at)
  values ('00000000-0000-0000-0000-00000000d001', encode(sha256(convert_to('acme-parasiz-anahtar-0123456789abcdef', 'UTF8')), 'hex'), now() + interval '30 days')$$);
select t.reddedilmeli('bağlantı özeti okunamaz', $$select token_hash from public.portal_links$$);
select t.reddedilmeli('ortak portal fonksiyonunu çağıramaz', $$select public.portal_view('acme-portal-anahtari-0123456789abcdef')$$);

-- Satış: müşteriyi görür ama kasa, portal ve yapay zekâ izni yok
select t.giris('b3');
select t.satir('satış şifre kayıtlarını görmez', 0, $$select id from public.client_credentials$$);
select t.reddedilmeli('satış şifre açamaz', $$select public.reveal_credential((select id from public.seo_keywords limit 1))$$);
select t.reddedilmeli('satış şifre ekleyemez', $$
  insert into public.client_credentials (client_id, title, secret_cipher) values ('00000000-0000-0000-0000-00000000d001', 'x', 'v1:a:b:c')$$);
select t.satir('satış portal bağlantılarını görmez', 0, $$select id from public.portal_links$$);
select t.reddedilmeli('satış portal bağlantısı açamaz', $$
  insert into public.portal_links (client_id, token_hash, expires_at)
  values ('00000000-0000-0000-0000-00000000d001', repeat('a', 64), now() + interval '1 day')$$);
select t.reddedilmeli('satış yapay zekâ taslağı kaydedemez', $$
  insert into public.content_drafts (client_id, topic, body, model) values ('00000000-0000-0000-0000-00000000d001', 'x', 'y', 'model-x')$$);
select t.satir('satış elle taslak kaydeder', 1, $$
  insert into public.content_drafts (client_id, topic, body) values ('00000000-0000-0000-0000-00000000d001', 'Elle', 'Metin')$$);
select t.satir('satış anahtar kelimeleri görür', 1, $$select 1 from public.seo_keywords$$);
select t.satir('satış denetimi görür', 1, $$select 1 from public.site_audits$$);

-- Hizmet ekibindeki rolsüz üye
select t.giris('b5');
select t.satir('üye kendi hizmetinin kelimelerini görür', 1, $$select 1 from public.seo_keywords$$);
select t.satir('üye kelime ekler', 1, $$
  insert into public.seo_keywords (client_service_id, keyword) values ('00000000-0000-0000-0000-00000000c001', 'depo kiralama')$$);
select t.reddedilmeli('üye başka hizmete kelime ekleyemez', $$
  insert into public.seo_keywords (client_service_id, keyword) values ('00000000-0000-0000-0000-00000000c002', 'x')$$);
select t.satir('üye sıra yazar', 1, $$
  insert into public.seo_rankings (keyword_id, checked_on, position)
  select id, '2026-12-03', null from public.seo_keywords where keyword = 'depo kiralama'$$);
select t.satir('üye sırayı düzeltir', 1, $$update public.seo_rankings set position = 12 where checked_on = '2026-12-03'$$);
select t.satir('üye backlinki günceller', 1, $$update public.seo_backlinks set status = 'lost'$$);
select t.satir('üye denetim kaydeder', 1, $$
  insert into public.site_audits (client_id, url) values ('00000000-0000-0000-0000-00000000d001', 'https://acme.test')$$);
select t.reddedilmeli('üye başka müşteriye denetim kaydedemez', $$
  insert into public.site_audits (client_id, url) values ('00000000-0000-0000-0000-00000000d002', 'https://baska.test')$$);
select t.satir('üye şifreleri görmez', 0, $$select id from public.client_credentials$$);
select t.satir('üye bakış kayıtlarını görmez', 0, $$select 1 from public.credential_access_logs$$);

-- İlgisiz kişi
select t.giris('b6');
select t.satir('ilgisiz kişi kelimeleri görmez', 0, $$select 1 from public.seo_keywords$$);
select t.satir('ilgisiz kişi sıraları görmez', 0, $$select 1 from public.seo_rankings$$);
select t.satir('ilgisiz kişi backlinkleri görmez', 0, $$select 1 from public.seo_backlinks$$);
select t.satir('ilgisiz kişi denetimleri görmez', 0, $$select 1 from public.site_audits$$);
select t.satir('ilgisiz kişi taslakları görmez', 0, $$select 1 from public.content_drafts$$);
select t.satir('ilgisiz kişi portal ziyaretlerini görmez', 0, $$select 1 from public.portal_visits$$);

-- Portal: yalnızca sunucu çağırır
reset role;
set local role service_role;
select t.satir('geçersiz anahtar boş döner', 1, $$select 1 where public.portal_view('yanlis-anahtar-0123456789abcdef-0123456789') is null$$);
select t.satir('kısa anahtar boş döner', 1, $$select 1 where public.portal_view('kisa') is null$$);
select t.satir('portal müşteri adını verir', 1, $$
  select 1 where public.portal_view('acme-portal-anahtari-0123456789abcdef') ->> 'client' = 'Acme'$$);
select t.esit('portal yalnızca gönderilmiş raporu verir', 1, $$
  select jsonb_array_length(public.portal_view('acme-portal-anahtari-0123456789abcdef') -> 'reports')$$);
select t.esit('portal yalnızca faturalı alacağı verir', 1, $$
  select jsonb_array_length(public.portal_view('acme-portal-anahtari-0123456789abcdef') -> 'receivables')$$);
select t.satir('portalda faturasız kayıt geçmez', 0, $$
  select 1 where public.portal_view('acme-portal-anahtari-0123456789abcdef')::text like '%Elden%'$$);
select t.satir('portalda başka müşterinin kaydı geçmez', 0, $$
  select 1 where public.portal_view('acme-portal-anahtari-0123456789abcdef')::text like '%Başka%'
     or public.portal_view('acme-portal-anahtari-0123456789abcdef')::text like '%baska%'$$);
select t.esit('para kapalı bağlantıda alacak dönmez', 0, $$
  select jsonb_array_length(public.portal_view('acme-parasiz-anahtar-0123456789abcdef') -> 'receivables')$$);
reset role;
select t.esit('ziyaret 10 dakikada bir kez yazılır', 2, $$select count(*) from public.portal_visits$$);
update public.portal_links set revoked_at = now() where label = 'Ali Bey';
update public.portal_links set expires_at = now() - interval '1 minute' where label is null;
set local role service_role;
select t.satir('kapatılan bağlantı boş döner', 1, $$select 1 where public.portal_view('acme-portal-anahtari-0123456789abcdef') is null$$);
select t.satir('süresi dolan bağlantı boş döner', 1, $$select 1 where public.portal_view('acme-parasiz-anahtar-0123456789abcdef') is null$$);
reset role;

do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
