-- Aşama 1: Temel
-- Kaynak: docs/VERI-TASARIMI.md, bölüm 1, 2 ve 8.
--
-- Bu dosyanın kurduğu düzen sonraki bütün aşamalar için geçerlidir:
--   * Yardımcı fonksiyonlar `private` şemasında durur; bu şema API'ye açık değildir.
--   * Hiçbir tablo ve fonksiyon varsayılan olarak kimseye açık değildir; her izin açıkça verilir.
--   * Her tabloda RLS açıktır ve kurallar rol adına değil izin anahtarına bakar.
--   * Okuma, ekleme, değiştirme ve silme için ayrı kural yazılır.

create schema if not exists private;

-- Supabase, public şemasındaki her yeni nesneyi anon ve authenticated rollerine
-- kendiliğinden açar. Bunu kapatıyoruz; izinler dosyanın sonunda tek tek verilir.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

-- Kullanıcı. Satır, auth.users kaydı oluşunca kendiliğinden açılır (aşağıdaki tetikleyici).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null default '',
  email text not null default '',
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint roles_system_not_archived check (not is_system or archived_at is null)
);

-- İzin anahtarları kodda kullanıldığı için yalnızca migration ile eklenir.
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
  section text not null,
  description text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles (id),
  permission_id uuid not null references public.permissions (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (role_id, permission_id)
);

create table public.profile_roles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  role_id uuid not null references public.roles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (profile_id, role_id)
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- İşlem kaydı. Satır değişmez; bu yüzden updated_at ve created_by yoktur,
-- işlemi yapan kişi actor_id sütunundadır.
-- required_permission doluysa satırı yalnızca o izne sahip olanlar görür
-- (faturasız kayıtların işlem kaydı böyle gizlenecek).
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  record_id uuid not null,
  old_data jsonb,
  new_data jsonb,
  required_permission text,
  created_at timestamptz not null default now()
);

create table public.file_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- Dosyanın kendisi Storage'da durur; bu tablo hangi kayda bağlı olduğunu tutar.
-- required_permission doluysa dosyayı yalnızca o izne sahip olanlar görür.
create table public.files (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.file_categories (id),
  bucket text not null default 'files',
  path text not null,
  name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  entity_table text not null,
  entity_id uuid not null,
  required_permission text references public.permissions (key),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  unique (bucket, path)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  title text not null,
  body text,
  link text,
  entity_table text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

-- Ayar anahtarları kodda kullanıldığı için yalnızca migration ile eklenir; değerleri ayarlardan değişir.
create table public.app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null default 'null'::jsonb,
  description text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

create table public.document_counters (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  year integer not null check (year between 2000 and 2999),
  last_number integer not null default 0 check (last_number >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (key, year)
);

-- Otomatik işlerin her çalışması. Yalnızca sunucu yazar.
create table public.cron_runs (
  id uuid primary key default gen_random_uuid(),
  job_key text not null,
  status text not null default 'running' check (status in ('running', 'success', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error text,
  details jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. İndeksler (yabancı anahtarlar ve sık kullanılan sorgular)
-- ---------------------------------------------------------------------------

create index role_permissions_permission_id_idx on public.role_permissions (permission_id);
create index profile_roles_role_id_idx on public.profile_roles (role_id);
create index activity_logs_record_idx on public.activity_logs (table_name, record_id, created_at desc);
create index activity_logs_actor_idx on public.activity_logs (actor_id, created_at desc);
create index activity_logs_created_at_idx on public.activity_logs (created_at desc);
create unique index file_categories_name_key on public.file_categories (lower(name)) where archived_at is null;
create index files_entity_idx on public.files (entity_table, entity_id);
create index files_category_id_idx on public.files (category_id);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);
create index cron_runs_job_idx on public.cron_runs (job_key, started_at desc);

-- ---------------------------------------------------------------------------
-- 3. Yetki fonksiyonları
-- ---------------------------------------------------------------------------

-- Oturumdaki kullanıcı aktif mi? Kapatılan hesabın açık kalmış oturumu hiçbir şey göremez.
create function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and p.archived_at is null
  );
$$;

-- Oturumdaki kullanıcının verilen izin anahtarı var mı?
create function private.has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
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

-- ---------------------------------------------------------------------------
-- 4. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- created_at, updated_at ve created_by alanlarını istemci belirleyemez.
create function private.set_audit_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := coalesce((select auth.uid()), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- cron_runs için: created_by sütunu olmayan tablolarda yalnızca tarihleri korur.
create function private.set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
  else
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- Her ekleme, değişiklik ve silmeyi activity_logs tablosuna yazar.
-- Tetikleyiciye verilen ilk değer, satırı görmek için gereken izin anahtarıdır (isteğe bağlı).
create function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    v_new := to_jsonb(new);
  end if;

  -- Yalnızca updated_at değiştiyse kayıt düşmez.
  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  insert into public.activity_logs (actor_id, action, table_name, record_id, old_data, new_data, required_permission)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id')::uuid,
    v_old,
    v_new,
    case when tg_nargs > 0 then nullif(tg_argv[0], '') end
  );
  return null;
end;
$$;

-- Değişmez tablolar için: değiştirme ve silmeyi herkes için reddeder.
create function private.reject_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% tablosundaki kayıtlar değiştirilemez ve silinemez', tg_table_name
    using errcode = 'P0001';
end;
$$;

-- auth.users kaydı oluşunca profili açar.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.phone
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- auth.users e-postası değişince profildeki kopyayı günceller.
create function private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = coalesce(new.email, '')
  where id = new.id;
  return new;
end;
$$;

-- Hesabı açıp kapatmak team.manage izni ister; kimse kendi hesabının durumunu değiştiremez.
create function private.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Sunucu tarafı (oturumsuz) işlemler serbesttir.
  if (select auth.uid()) is null then
    return new;
  end if;

  if new.is_active is distinct from old.is_active
     or new.archived_at is distinct from old.archived_at then
    if not private.has_permission('team.manage') then
      raise exception 'Hesap durumunu değiştirme izniniz yok' using errcode = '42501';
    end if;
    if new.id = (select auth.uid()) then
      raise exception 'Kendi hesabınızın durumunu değiştiremezsiniz' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Belge numarası sayacı. Yalnızca başka veritabanı fonksiyonları çağırır;
-- işlem geri alınırsa numara da geri alınır, böylece numaralarda boşluk oluşmaz.
create function private.next_document_number(p_key text, p_year integer)
returns integer
language sql
security definer
set search_path = ''
as $$
  insert into public.document_counters (key, year, last_number)
  values (p_key, p_year, 1)
  on conflict (key, year)
  do update set last_number = public.document_counters.last_number + 1
  returning last_number;
$$;

-- ---------------------------------------------------------------------------
-- 5. Başlangıç verisi (işlem kaydı tetikleyicilerinden önce, kayıt kalabalığı olmasın diye)
-- ---------------------------------------------------------------------------

insert into public.roles (key, name, is_system) values
  ('partner', 'Ortak', true),
  ('manager', 'Yönetici', true),
  ('accounting', 'Muhasebe', true),
  ('sales', 'Satış', true),
  ('operations', 'Operasyon', true),
  ('member', 'Ekip üyesi', true);

insert into public.permissions (key, section, description) values
  ('team.manage', 'Ekip', 'Kullanıcı davet etme, kişi bilgisini düzenleme, hesabı açıp kapatma'),
  ('roles.manage', 'Ekip', 'Rol tanımlama, role izin verme, kişiye rol verme'),
  ('users.reset_password', 'Ekip', 'Başka bir kullanıcının şifresini sıfırlama'),
  ('partners.manage', 'Ekip', 'Ortak kaydı ekleme ve kapatma'),
  ('settings.manage', 'Ayarlar', 'Şirket bilgisi, belge numara düzeni ve listeleri yönetme'),
  ('activity.view', 'Sistem', 'İşlem kayıtlarını görme'),
  ('system.view', 'Sistem', 'Otomatik işlerin çalışma kayıtlarını görme'),
  ('files.view', 'Dosyalar', 'Dosyaları görme'),
  ('files.manage', 'Dosyalar', 'Dosya ekleme, adını değiştirme, arşivleme');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('partner', 'team.manage'),
  ('partner', 'roles.manage'),
  ('partner', 'users.reset_password'),
  ('partner', 'partners.manage'),
  ('partner', 'settings.manage'),
  ('partner', 'activity.view'),
  ('partner', 'system.view'),
  ('partner', 'files.view'),
  ('partner', 'files.manage'),
  ('manager', 'team.manage'),
  ('manager', 'settings.manage'),
  ('manager', 'activity.view'),
  ('manager', 'files.view'),
  ('manager', 'files.manage'),
  ('accounting', 'files.view'),
  ('accounting', 'files.manage'),
  ('sales', 'files.view'),
  ('sales', 'files.manage'),
  ('operations', 'files.view'),
  ('operations', 'files.manage'),
  ('member', 'files.view'),
  ('member', 'files.manage')
) as m (role_key, permission_key)
join public.roles r on r.key = m.role_key
join public.permissions p on p.key = m.permission_key;

insert into public.app_settings (key, value, description) values
  ('company', '{"name": "Welistup"}', 'Şirket bilgisi: ad, unvan, vergi bilgisi, adres'),
  ('document_numbering', '{"offer": {"prefix": "TKL", "digits": 4}, "proforma": {"prefix": "PRF", "digits": 4}}',
   'Belge numara düzeni: önek-yıl-sıra'),
  ('prices_include_vat', 'null',
   'Girilen fiyat KDV dahil mi (true) hariç mi (false). İlk fiyat girilmeden önce seçilmelidir.');

-- ---------------------------------------------------------------------------
-- 6. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  -- created_at, updated_at, created_by koruması
  foreach t in array array[
    'profiles', 'roles', 'permissions', 'role_permissions', 'profile_roles', 'partners',
    'file_categories', 'files', 'notifications', 'app_settings', 'document_counters'
  ] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
  end loop;

  -- İşlem kaydı. Bildirimler, sayaçlar ve otomatik iş kayıtları kalabalık yaratmasın diye dışarıda.
  foreach t in array array[
    'profiles', 'roles', 'permissions', 'role_permissions', 'profile_roles', 'partners',
    'file_categories', 'files', 'app_settings'
  ] loop
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
       for each row execute function private.log_activity()', t);
  end loop;
end;
$$;

create trigger set_timestamps before insert or update on public.cron_runs
  for each row execute function private.set_timestamps();

create trigger reject_change before update or delete on public.activity_logs
  for each row execute function private.reject_change();

create trigger reject_truncate before truncate on public.activity_logs
  for each statement execute function private.reject_change();

create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (new.email is distinct from old.email)
  execute function private.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- 7. RLS kuralları
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profile_roles enable row level security;
alter table public.partners enable row level security;
alter table public.activity_logs enable row level security;
alter table public.file_categories enable row level security;
alter table public.files enable row level security;
alter table public.notifications enable row level security;
alter table public.app_settings enable row level security;
alter table public.document_counters enable row level security;
alter table public.cron_runs enable row level security;

-- profiles: ekipteki herkes birbirini görür; kişi kendi adını ve telefonunu,
-- team.manage sahibi herkesinkini düzenler. Ekleme yalnızca davetle (auth.users) olur.
create policy profiles_select on public.profiles for select to authenticated
  using ((select private.is_active_user()));
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.is_active_user())
         and (id = (select auth.uid()) or (select private.has_permission('team.manage'))))
  with check ((select private.is_active_user())
         and (id = (select auth.uid()) or (select private.has_permission('team.manage'))));

-- roles
create policy roles_select on public.roles for select to authenticated
  using ((select private.is_active_user()));
create policy roles_insert on public.roles for insert to authenticated
  with check ((select private.has_permission('roles.manage')));
create policy roles_update on public.roles for update to authenticated
  using ((select private.has_permission('roles.manage')))
  with check ((select private.has_permission('roles.manage')));

-- permissions: yalnızca okunur
create policy permissions_select on public.permissions for select to authenticated
  using ((select private.is_active_user()));

-- role_permissions
create policy role_permissions_select on public.role_permissions for select to authenticated
  using ((select private.is_active_user()));
create policy role_permissions_insert on public.role_permissions for insert to authenticated
  with check ((select private.has_permission('roles.manage')));
create policy role_permissions_delete on public.role_permissions for delete to authenticated
  using ((select private.has_permission('roles.manage')));

-- profile_roles: kimse kendi rolünü değiştiremez
create policy profile_roles_select on public.profile_roles for select to authenticated
  using ((select private.is_active_user()));
create policy profile_roles_insert on public.profile_roles for insert to authenticated
  with check ((select private.has_permission('roles.manage')) and profile_id <> (select auth.uid()));
create policy profile_roles_delete on public.profile_roles for delete to authenticated
  using ((select private.has_permission('roles.manage')) and profile_id <> (select auth.uid()));

-- partners
create policy partners_select on public.partners for select to authenticated
  using ((select private.is_active_user()));
create policy partners_insert on public.partners for insert to authenticated
  with check ((select private.has_permission('partners.manage')));
create policy partners_update on public.partners for update to authenticated
  using ((select private.has_permission('partners.manage')))
  with check ((select private.has_permission('partners.manage')));

-- activity_logs: yalnızca okunur; satır ek izin istiyorsa o da aranır
create policy activity_logs_select on public.activity_logs for select to authenticated
  using ((select private.has_permission('activity.view'))
         and (required_permission is null or private.has_permission(required_permission)));

-- file_categories
create policy file_categories_select on public.file_categories for select to authenticated
  using ((select private.is_active_user()));
create policy file_categories_insert on public.file_categories for insert to authenticated
  with check ((select private.has_permission('settings.manage')));
create policy file_categories_update on public.file_categories for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

-- files
create policy files_select on public.files for select to authenticated
  using ((select private.has_permission('files.view'))
         and (required_permission is null or private.has_permission(required_permission)));
create policy files_insert on public.files for insert to authenticated
  with check ((select private.has_permission('files.manage'))
         and (required_permission is null or private.has_permission(required_permission)));
create policy files_update on public.files for update to authenticated
  using ((select private.has_permission('files.manage'))
         and (required_permission is null or private.has_permission(required_permission)))
  with check ((select private.has_permission('files.manage'))
         and (required_permission is null or private.has_permission(required_permission)));

-- notifications: kişi yalnızca kendi bildirimini görür ve okundu işaretler; bildirimi sunucu yazar
create policy notifications_select on public.notifications for select to authenticated
  using ((select private.is_active_user()) and profile_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using ((select private.is_active_user()) and profile_id = (select auth.uid()))
  with check ((select private.is_active_user()) and profile_id = (select auth.uid()));

-- app_settings
create policy app_settings_select on public.app_settings for select to authenticated
  using ((select private.is_active_user()));
create policy app_settings_update on public.app_settings for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

-- document_counters: yalnızca okunur
create policy document_counters_select on public.document_counters for select to authenticated
  using ((select private.has_permission('settings.manage')));

-- cron_runs: yalnızca okunur
create policy cron_runs_select on public.cron_runs for select to authenticated
  using ((select private.has_permission('system.view')));

-- ---------------------------------------------------------------------------
-- 8. İzinler: önce her şey kapatılır, sonra gerekenler tek tek açılır
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on schema private from public, anon;

-- RLS kuralları yetki fonksiyonlarını oturumdaki kullanıcı adına çağırır.
grant usage on schema private to authenticated;
grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;

-- İstemcinin yazabileceği sütunlar açıkça sayılır; gerisi (id, key, is_system, e-posta, tarihler) kapalıdır.
grant select on public.profiles to authenticated;
grant update (full_name, phone, is_active, archived_at) on public.profiles to authenticated;

grant select on public.roles to authenticated;
grant insert (key, name) on public.roles to authenticated;
grant update (name, archived_at) on public.roles to authenticated;

grant select on public.permissions to authenticated;

grant select, delete on public.role_permissions to authenticated;
grant insert (role_id, permission_id) on public.role_permissions to authenticated;

grant select, delete on public.profile_roles to authenticated;
grant insert (profile_id, role_id) on public.profile_roles to authenticated;

grant select on public.partners to authenticated;
grant insert (profile_id, is_active) on public.partners to authenticated;
grant update (is_active, archived_at) on public.partners to authenticated;

grant select on public.activity_logs to authenticated;

grant select on public.file_categories to authenticated;
grant insert (name, sort_order) on public.file_categories to authenticated;
grant update (name, sort_order, archived_at) on public.file_categories to authenticated;

grant select on public.files to authenticated;
grant insert (category_id, bucket, path, name, mime_type, size_bytes, entity_table, entity_id, required_permission)
  on public.files to authenticated;
grant update (category_id, name, archived_at) on public.files to authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant select on public.app_settings to authenticated;
grant update (value) on public.app_settings to authenticated;

grant select on public.document_counters to authenticated;
grant select on public.cron_runs to authenticated;
