-- Mobitek listesinin ikinci bölümü (5 Aralık 2026):
-- şifre kasası, SEO takibi (anahtar kelime, sıra, backlink), site denetimi, içerik taslağı, müşteri portalı.
-- Hiçbir satır silinmez.

-- ---------------------------------------------------------------------------
-- 1. İzinler
-- ---------------------------------------------------------------------------

insert into public.permissions (key, section, description) values
  ('credentials.view', 'Müşteri', 'Müşterinin panel ve hesap şifrelerini görme (her bakış kaydedilir)'),
  ('credentials.manage', 'Müşteri', 'Şifre ekleme, değiştirme, kaldırma; kimin baktığını görme'),
  ('portal.manage', 'Müşteri', 'Müşteri portalı bağlantısı açma ve kapatma'),
  ('ai.use', 'Müşteri', 'Yapay zekâ ile içerik taslağı üretme (kullanım ücretlidir)');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('partner', 'credentials.view'), ('partner', 'credentials.manage'), ('partner', 'portal.manage'), ('partner', 'ai.use'),
  ('manager', 'credentials.view'), ('manager', 'credentials.manage'), ('manager', 'portal.manage'), ('manager', 'ai.use')
) as x (role_key, permission_key)
join public.roles r on r.key = x.role_key
join public.permissions p on p.key = x.permission_key;

-- ---------------------------------------------------------------------------
-- 2. Şifre kasası
-- ---------------------------------------------------------------------------

-- Şifre veritabanına şifrelenmiş gelir (uygulama AES-256-GCM ile şifreler; anahtar veritabanında durmaz).
-- Şifreli metin sütunu doğrudan okunamaz; yalnızca reveal_credential verir ve her bakışı kaydeder.
create table public.client_credentials (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  client_service_id uuid references public.client_services (id),
  kind text not null default 'other' check (kind in ('site', 'hosting', 'ads', 'analytics', 'social', 'email', 'other')),
  title text not null check (length(trim(title)) > 0),
  url text,
  username text,
  secret_cipher text not null check (secret_cipher like 'v1:%'),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index client_credentials_client_idx on public.client_credentials (client_id) where archived_at is null;
create index client_credentials_service_idx on public.client_credentials (client_service_id);
create index client_credentials_created_by_idx on public.client_credentials (created_by);

create table public.credential_access_logs (
  id uuid primary key default gen_random_uuid(),
  credential_id uuid not null references public.client_credentials (id),
  profile_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index credential_access_logs_credential_idx on public.credential_access_logs (credential_id, created_at desc);
create index credential_access_logs_profile_idx on public.credential_access_logs (profile_id);

-- ---------------------------------------------------------------------------
-- 3. SEO takibi
-- ---------------------------------------------------------------------------

create table public.seo_keywords (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  keyword text not null check (length(trim(keyword)) > 0),
  target_url text,
  search_volume integer check (search_volume is null or search_volume >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index seo_keywords_service_keyword_key on public.seo_keywords (client_service_id, lower(keyword))
  where archived_at is null;
create index seo_keywords_created_by_idx on public.seo_keywords (created_by);

-- Sıra: bir kelime için günde tek ölçüm. position boşsa "ilk 100'de yok" demektir.
create table public.seo_rankings (
  id uuid primary key default gen_random_uuid(),
  keyword_id uuid not null references public.seo_keywords (id),
  checked_on date not null,
  position integer check (position is null or position between 1 and 100),
  url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint seo_rankings_keyword_day_key unique (keyword_id, checked_on)
);
create index seo_rankings_created_by_idx on public.seo_rankings (created_by);

create table public.seo_backlinks (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  source_url text not null check (length(trim(source_url)) > 0),
  target_url text,
  anchor text,
  status text not null default 'live' check (status in ('planned', 'live', 'lost')),
  placed_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index seo_backlinks_service_idx on public.seo_backlinks (client_service_id) where archived_at is null;
create index seo_backlinks_created_by_idx on public.seo_backlinks (created_by);

-- ---------------------------------------------------------------------------
-- 4. Site denetimi ve içerik taslağı
-- ---------------------------------------------------------------------------

-- Denetim sonucu bir kez yazılır, sonradan değişmez; yalnızca kaldırılabilir.
create table public.site_audits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  client_service_id uuid references public.client_services (id),
  url text not null check (length(trim(url)) > 0),
  pages_checked integer not null default 0 check (pages_checked >= 0),
  score integer check (score is null or score between 0 and 100),
  issues jsonb not null default '[]'::jsonb,
  pages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index site_audits_client_idx on public.site_audits (client_id, created_at desc);
create index site_audits_service_idx on public.site_audits (client_service_id);
create index site_audits_created_by_idx on public.site_audits (created_by);

-- model doluysa taslağı yapay zekâ üretmiştir; bunun için 'ai.use' izni gerekir.
create table public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  client_service_id uuid references public.client_services (id),
  kind text not null default 'blog' check (kind in ('blog', 'service', 'category', 'meta', 'social', 'other')),
  topic text not null check (length(trim(topic)) > 0),
  keyword text,
  instructions text,
  body text not null default '',
  model text,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index content_drafts_client_idx on public.content_drafts (client_id, created_at desc);
create index content_drafts_service_idx on public.content_drafts (client_service_id);
create index content_drafts_created_by_idx on public.content_drafts (created_by);

-- ---------------------------------------------------------------------------
-- 5. Müşteri portalı
-- ---------------------------------------------------------------------------

-- Müşteriye verilen bağlantı. Bağlantıdaki anahtarın kendisi saklanmaz, yalnızca özeti (SHA-256) saklanır;
-- özet sütunu da okunamaz. show_finance kapalıyken portalda para bilgisi görünmez.
create table public.portal_links (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  label text,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  show_finance boolean not null default false,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index portal_links_client_idx on public.portal_links (client_id);
create index portal_links_created_by_idx on public.portal_links (created_by);

create table public.portal_visits (
  id uuid primary key default gen_random_uuid(),
  portal_link_id uuid not null references public.portal_links (id),
  created_at timestamptz not null default now()
);
create index portal_visits_link_idx on public.portal_visits (portal_link_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. Tetikleyiciler ve izinler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['client_credentials', 'seo_keywords', 'seo_rankings', 'seo_backlinks', 'site_audits', 'content_drafts', 'portal_links'] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
  end loop;
  foreach t in array array['client_credentials', 'credential_access_logs', 'seo_keywords', 'seo_rankings', 'seo_backlinks',
                           'site_audits', 'content_drafts', 'portal_links', 'portal_visits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['credential_access_logs', 'seo_keywords', 'seo_rankings', 'seo_backlinks', 'site_audits', 'content_drafts', 'portal_visits'] loop
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

create trigger log_activity after insert or update or delete on public.client_credentials
  for each row execute function private.log_activity('credentials.manage');
create trigger log_activity after insert or update or delete on public.portal_links
  for each row execute function private.log_activity('portal.manage');

-- Şifreli metin ve bağlantı özeti okunamaz.
grant select (id, client_id, client_service_id, kind, title, url, username, notes, created_at, updated_at, created_by, archived_at)
  on public.client_credentials to authenticated;
grant insert (client_id, client_service_id, kind, title, url, username, secret_cipher, notes) on public.client_credentials to authenticated;
grant update (client_service_id, kind, title, url, username, secret_cipher, notes, archived_at) on public.client_credentials to authenticated;

grant select (id, client_id, label, show_finance, expires_at, revoked_at, created_at, updated_at, created_by)
  on public.portal_links to authenticated;
grant insert (client_id, label, token_hash, show_finance, expires_at) on public.portal_links to authenticated;
grant update (label, show_finance, expires_at, revoked_at) on public.portal_links to authenticated;

grant insert (client_service_id, keyword, target_url, search_volume) on public.seo_keywords to authenticated;
grant update (keyword, target_url, search_volume, archived_at) on public.seo_keywords to authenticated;
grant insert (keyword_id, checked_on, position, url) on public.seo_rankings to authenticated;
grant update (position, url) on public.seo_rankings to authenticated;
grant insert (client_service_id, source_url, target_url, anchor, status, placed_on, notes) on public.seo_backlinks to authenticated;
grant update (source_url, target_url, anchor, status, placed_on, notes, archived_at) on public.seo_backlinks to authenticated;
grant insert (client_id, client_service_id, url, pages_checked, score, issues, pages) on public.site_audits to authenticated;
grant update (archived_at) on public.site_audits to authenticated;
grant insert (client_id, client_service_id, kind, topic, keyword, instructions, body, model, input_tokens, output_tokens)
  on public.content_drafts to authenticated;
grant update (topic, body, archived_at) on public.content_drafts to authenticated;

-- Şifre: izni olan ve müşteriyi gören kişi.
create policy client_credentials_select on public.client_credentials for select to authenticated
  using ((select private.has_permission('credentials.view'))
         and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy client_credentials_insert on public.client_credentials for insert to authenticated
  with check ((select private.has_permission('credentials.manage'))
              and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy client_credentials_update on public.client_credentials for update to authenticated
  using ((select private.has_permission('credentials.manage'))
         and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)))
  with check ((select private.has_permission('credentials.manage'))
              and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy credential_access_logs_select on public.credential_access_logs for select to authenticated
  using ((select private.has_permission('credentials.manage')));

-- SEO: hizmeti gören görür; hizmet ekibi ve müşteri yöneten yazar.
create policy seo_keywords_select on public.seo_keywords for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_service_member(client_service_id));
create policy seo_keywords_insert on public.seo_keywords for insert to authenticated
  with check ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id));
create policy seo_keywords_update on public.seo_keywords for update to authenticated
  using ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id))
  with check ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id));

create policy seo_rankings_select on public.seo_rankings for select to authenticated
  using (exists (select 1 from public.seo_keywords k where k.id = keyword_id));
create policy seo_rankings_insert on public.seo_rankings for insert to authenticated
  with check (exists (select 1 from public.seo_keywords k where k.id = keyword_id
              and ((select private.has_permission('clients.manage')) or private.is_service_member(k.client_service_id))));
create policy seo_rankings_update on public.seo_rankings for update to authenticated
  using (exists (select 1 from public.seo_keywords k where k.id = keyword_id
         and ((select private.has_permission('clients.manage')) or private.is_service_member(k.client_service_id))))
  with check (exists (select 1 from public.seo_keywords k where k.id = keyword_id
              and ((select private.has_permission('clients.manage')) or private.is_service_member(k.client_service_id))));

create policy seo_backlinks_select on public.seo_backlinks for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_service_member(client_service_id));
create policy seo_backlinks_insert on public.seo_backlinks for insert to authenticated
  with check ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id));
create policy seo_backlinks_update on public.seo_backlinks for update to authenticated
  using ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id))
  with check ((select private.has_permission('clients.manage')) or private.is_service_member(client_service_id));

-- Denetim ve taslak: müşteriyi gören görür ve ekler; ekleyen ya da müşteri yöneten kaldırır.
create policy site_audits_select on public.site_audits for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy site_audits_insert on public.site_audits for insert to authenticated
  with check ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy site_audits_update on public.site_audits for update to authenticated
  using ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()))
  with check ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()));

create policy content_drafts_select on public.content_drafts for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy content_drafts_insert on public.content_drafts for insert to authenticated
  with check (((select private.has_permission('clients.view')) or private.is_client_member(client_id))
              and (model is null or (select private.has_permission('ai.use'))));
create policy content_drafts_update on public.content_drafts for update to authenticated
  using ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()))
  with check ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()));

-- Portal bağlantısı: izni olan ve müşteriyi gören kişi.
create policy portal_links_select on public.portal_links for select to authenticated
  using ((select private.has_permission('portal.manage'))
         and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy portal_links_insert on public.portal_links for insert to authenticated
  with check ((select private.has_permission('portal.manage'))
              and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy portal_links_update on public.portal_links for update to authenticated
  using ((select private.has_permission('portal.manage'))
         and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)))
  with check ((select private.has_permission('portal.manage'))
              and ((select private.has_permission('clients.view')) or private.is_client_member(client_id)));
create policy portal_visits_select on public.portal_visits for select to authenticated
  using (exists (select 1 from public.portal_links l where l.id = portal_link_id));

-- ---------------------------------------------------------------------------
-- 7. Fonksiyonlar
-- ---------------------------------------------------------------------------

-- Şifreli metni verir ve bakışı kaydeder. Çözme işi uygulamadadır.
create function public.reveal_credential(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.client_credentials;
begin
  select * into v from public.client_credentials where id = p_id and archived_at is null;
  if not found
     or not private.has_permission('credentials.view')
     or not (private.has_permission('clients.view') or private.is_client_member(v.client_id)) then
    raise exception 'Kayıt bulunamadı' using errcode = 'P0002';
  end if;
  insert into public.credential_access_logs (credential_id, profile_id) values (v.id, (select auth.uid()));
  return v.secret_cipher;
end;
$$;

-- Portal sayfasının verisi. Yalnızca uygulama sunucusu çağırır (service_role); tarayıcıdan çağrılamaz.
-- Geçersiz, süresi dolmuş ya da kapatılmış bağlantıda null döner. Faturasız kayıtlar hiçbir durumda dönmez.
create function public.portal_view(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.portal_links;
  v_client public.clients;
begin
  if p_token is null or length(p_token) < 32 then
    return null;
  end if;
  select * into v_link from public.portal_links
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and revoked_at is null and expires_at > now();
  if not found then
    return null;
  end if;
  select * into v_client from public.clients where id = v_link.client_id and archived_at is null;
  if not found then
    return null;
  end if;

  -- Ziyaret kaydı: aynı bağlantı için 10 dakikada bir satır.
  if not exists (select 1 from public.portal_visits pv
                 where pv.portal_link_id = v_link.id and pv.created_at > now() - interval '10 minutes') then
    insert into public.portal_visits (portal_link_id) values (v_link.id);
  end if;

  return jsonb_build_object(
    'client', v_client.name,
    'expires_at', v_link.expires_at,
    'show_finance', v_link.show_finance,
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
    'receivables', case when v_link.show_finance then (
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

revoke all on function public.reveal_credential(uuid), public.portal_view(text) from public, anon, authenticated;
grant execute on function public.reveal_credential(uuid) to authenticated;
grant execute on function public.portal_view(text) to service_role;
