-- Üç değişiklik:
-- 1. Katalogda "SEO hizmeti" işareti: hizmet sayfasında SEO sekmeleri buna göre açılır.
-- 2. Yapay zekâ modeli ayarı.
-- 3. Müşteri portalı bağlantıyla değil, kullanıcı adı ve şifreyle açılır. Hesabı ekip açar; dışarıdan kayıt yoktur.

-- ---------------------------------------------------------------------------
-- 1. SEO hizmeti işareti
-- ---------------------------------------------------------------------------

alter table public.services add column is_seo boolean not null default false;
update public.services set is_seo = true where name in ('SEO', 'Backlink', 'İçerik');
grant insert (is_seo), update (is_seo) on public.services to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Yapay zekâ modeli
-- ---------------------------------------------------------------------------

insert into public.app_settings (key, value, description) values
  ('ai_model', '"claude-opus-5-5"', 'İçerik taslağı üretirken kullanılan yapay zekâ modeli');

-- ---------------------------------------------------------------------------
-- 3. Portal hesapları
-- ---------------------------------------------------------------------------

-- Müşterinin portal hesabı. Şifrenin kendisi saklanmaz; uygulamada scrypt ile özetlenir ve özet sütunu okunamaz.
-- Art arda 5 hatalı denemede hesap 15 dakika kilitlenir.
create table public.portal_accounts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  username text not null check (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  full_name text,
  password_hash text not null check (password_hash ~ '^scrypt\$'),
  show_finance boolean not null default false,
  is_active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  password_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index portal_accounts_username_key on public.portal_accounts (username);
create index portal_accounts_client_idx on public.portal_accounts (client_id);
create index portal_accounts_created_by_idx on public.portal_accounts (created_by);

-- Oturumlar portal_links tablosunda durur: her girişte bir satır açılır, anahtarı tarayıcı çerezindedir.
-- Hesaba bağlı olmayan eski satırlar (adresle açılan bağlantılar) artık geçersizdir.
alter table public.portal_links add column account_id uuid references public.portal_accounts (id);
create index portal_links_account_idx on public.portal_links (account_id);

-- Şifre değişince tarih yenilenir ve kilit kalkar; o tarihten önce açılmış oturumlar geçersiz sayılır.
create function private.portal_account_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.password_hash is distinct from old.password_hash then
    new.password_changed_at := clock_timestamp();
    new.failed_attempts := 0;
    new.locked_until := null;
  end if;
  return new;
end;
$$;

-- İşlem kaydı: şifre özeti kayda yazılmaz, yalnızca değiştiği yazılır. Giriş sayaçları kayıt düşmez.
create function private.log_portal_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_skip text[] := array['password_hash', 'updated_at', 'failed_attempts', 'locked_until', 'last_login_at'];
  v_old jsonb;
  v_new jsonb := to_jsonb(new) - v_skip;
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old) - v_skip;
    if v_old = v_new then
      return null;
    end if;
  end if;
  insert into public.activity_logs (actor_id, action, table_name, record_id, old_data, new_data, required_permission)
  values ((select auth.uid()), lower(tg_op), tg_table_name, new.id, v_old, v_new, 'portal.manage');
  return null;
end;
$$;

create trigger set_audit_fields before insert or update on public.portal_accounts
  for each row execute function private.set_audit_fields();
create trigger portal_account_guard before update on public.portal_accounts
  for each row execute function private.portal_account_guard();
create trigger log_portal_account after insert or update on public.portal_accounts
  for each row execute function private.log_portal_account();

alter table public.portal_accounts enable row level security;
revoke all on public.portal_accounts from public, anon, authenticated;
grant select (id, client_id, username, full_name, show_finance, is_active, locked_until, last_login_at, password_changed_at,
              created_at, updated_at, created_by)
  on public.portal_accounts to authenticated;
grant insert (client_id, username, full_name, password_hash, show_finance) on public.portal_accounts to authenticated;
grant update (full_name, password_hash, show_finance, is_active) on public.portal_accounts to authenticated;
grant select (account_id) on public.portal_links to authenticated;

create policy portal_accounts_select on public.portal_accounts for select to authenticated
  using ((select private.has_permission('portal.manage'))
         and exists (select 1 from public.clients c where c.id = client_id));
create policy portal_accounts_insert on public.portal_accounts for insert to authenticated
  with check ((select private.has_permission('portal.manage'))
              and exists (select 1 from public.clients c where c.id = client_id));
create policy portal_accounts_update on public.portal_accounts for update to authenticated
  using ((select private.has_permission('portal.manage'))
         and exists (select 1 from public.clients c where c.id = client_id))
  with check ((select private.has_permission('portal.manage'))
              and exists (select 1 from public.clients c where c.id = client_id));

-- Giriş, iki adımda ve yalnızca uygulama sunucusundan (service_role) yapılır.
-- Birinci adım: kullanıcı adının şifre özetini verir. Şifreyi uygulama doğrular.
create function public.portal_login_lookup(p_username text)
returns table (account_id uuid, password_hash text, locked boolean)
language sql
security definer
set search_path = ''
stable
as $$
  select a.id, a.password_hash, coalesce(a.locked_until > now(), false)
  from public.portal_accounts a
  join public.clients c on c.id = a.client_id
  where a.username = lower(trim(p_username)) and a.is_active and c.archived_at is null;
$$;

-- İkinci adım: sonucu yazar. Şifre doğruysa oturum açar (7 gün), yanlışsa sayacı artırır.
create function public.portal_login_finish(p_account_id uuid, p_ok boolean, p_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.portal_accounts;
begin
  select * into v from public.portal_accounts where id = p_account_id for update;
  if not found or not v.is_active or coalesce(v.locked_until > now(), false) then
    return false;
  end if;
  if not coalesce(p_ok, false) then
    update public.portal_accounts
    set failed_attempts = case when v.failed_attempts + 1 >= 5 then 0 else v.failed_attempts + 1 end,
        locked_until = case when v.failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
    where id = v.id;
    return false;
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  update public.portal_accounts set failed_attempts = 0, locked_until = null, last_login_at = now() where id = v.id;
  insert into public.portal_links (client_id, account_id, label, token_hash, show_finance, expires_at)
  values (v.client_id, v.id, 'Oturum', p_token_hash, v.show_finance, now() + interval '7 days');
  return true;
end;
$$;

create function public.portal_logout(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.portal_links set revoked_at = now()
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and revoked_at is null;
$$;

-- Portal sayfasının verisi. Yalnızca uygulama sunucusu çağırır (service_role); tarayıcıdan çağrılamaz.
-- Oturum geçersizse, süresi dolduysa, hesap kapatıldıysa ya da şifre sonradan değiştiyse null döner.
-- Para bilgisi hesabın o anki ayarına bağlıdır. Faturasız kayıtlar hiçbir durumda dönmez.
create or replace function public.portal_view(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.portal_links;
  v_account public.portal_accounts;
  v_client public.clients;
begin
  if p_token is null or length(p_token) < 32 then
    return null;
  end if;
  select * into v_link from public.portal_links
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and revoked_at is null and expires_at > now() and account_id is not null;
  if not found then
    return null;
  end if;
  select * into v_account from public.portal_accounts
  where id = v_link.account_id and is_active and password_changed_at <= v_link.created_at;
  if not found then
    return null;
  end if;
  select * into v_client from public.clients where id = v_account.client_id and archived_at is null;
  if not found then
    return null;
  end if;

  -- Ziyaret kaydı: aynı oturum için 10 dakikada bir satır.
  if not exists (select 1 from public.portal_visits pv
                 where pv.portal_link_id = v_link.id and pv.created_at > now() - interval '10 minutes') then
    insert into public.portal_visits (portal_link_id) values (v_link.id);
  end if;

  return jsonb_build_object(
    'client', v_client.name,
    'user', coalesce(nullif(trim(v_account.full_name), ''), v_account.username),
    'expires_at', v_link.expires_at,
    'show_finance', v_account.show_finance,
    'services', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', coalesce(nullif(trim(cs.name), ''), sv.name),
        'service', sv.name,
        'start_date', cs.start_date,
        'end_date', cs.end_date) order by sv.name, cs.start_date), '[]'::jsonb)
      from public.client_services cs
      join public.services sv on sv.id = cs.service_id
      where cs.client_id = v_client.id and cs.archived_at is null
        and (cs.end_date is null or cs.end_date >= current_date)),
    'reports', (
      select coalesce(jsonb_agg(x.j order by x.period_month desc, x.name), '[]'::jsonb)
      from (
        select r.period_month, coalesce(nullif(trim(cs.name), ''), sv.name) as name,
          jsonb_build_object(
            'period_month', r.period_month,
            'sent_at', r.sent_at,
            'link', r.link,
            'name', coalesce(nullif(trim(cs.name), ''), sv.name),
            'service', sv.name) as j
        from public.reports r
        join public.client_services cs on cs.id = r.client_service_id
        join public.services sv on sv.id = cs.service_id
        where cs.client_id = v_client.id and r.archived_at is null and r.status = 'sent'
          and r.period_month >= (date_trunc('month', now()) - interval '24 months')::date
      ) x),
    'receivables', case when v_account.show_finance then (
      select coalesce(jsonb_agg(x.j order by x.period_month desc, x.due_date desc), '[]'::jsonb)
      from (
        select r.period_month, r.due_date,
          jsonb_build_object(
            'description', r.description,
            'period_month', r.period_month,
            'due_date', r.due_date,
            'gross_amount', r.gross_amount,
            'remaining_amount', b.remaining_amount,
            'status', b.status,
            'invoice_number', (select i.number from public.invoice_receivables ir
                               join public.invoices i on i.id = ir.invoice_id
                               where ir.receivable_id = r.id and i.cancelled_at is null)) as j
        from public.receivables r
        join public.receivable_balances b on b.receivable_id = r.id
        where r.client_id = v_client.id and r.cancelled_at is null and r.account_kind = 'invoiced'
          and (b.remaining_amount > 0 or r.period_month >= (date_trunc('month', now()) - interval '12 months')::date)
      ) x) else '[]'::jsonb end);
end;
$$;

revoke all on function public.portal_login_lookup(text), public.portal_login_finish(uuid, boolean, text),
  public.portal_logout(text), public.portal_view(text) from public, anon, authenticated;
grant execute on function public.portal_login_lookup(text), public.portal_login_finish(uuid, boolean, text),
  public.portal_logout(text), public.portal_view(text) to service_role;

revoke all on function private.portal_account_guard(), private.log_portal_account() from public, anon, authenticated;

-- Ekip artık portal_links satırı açmaz ve değiştirmez; oturumu yalnızca giriş fonksiyonu açar.
revoke insert, update on public.portal_links from authenticated;
