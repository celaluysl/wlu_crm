-- Aşama 2: Müşteri, hizmet ve satış
-- Kaynak: docs/VERI-TASARIMI.md, bölüm 3, 4 ve 8.
-- Düzen Aşama 1 ile aynıdır: RLS her tabloda açık, izinler dosyanın sonunda tek tek verilir.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Listeler ve hizmet kataloğu
-- ---------------------------------------------------------------------------

create table public.client_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.client_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- outcome: aşamanın anlamı. Kazanılan teklif lead'i 'won' aşamasına taşır.
create table public.lead_stages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  outcome text not null default 'open' check (outcome in ('open', 'won', 'lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- Hizmet kataloğu. Hosting ayrı bir bölüm değil, is_hosting işaretli bir hizmettir.
create table public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.service_categories (id),
  name text not null,
  description text,
  default_billing_period text not null default 'monthly'
    check (default_billing_period in ('monthly', 'one_time', 'yearly', 'custom')),
  default_vat_rate numeric(5,2) not null default 20 check (default_vat_rate between 0 and 100),
  is_hosting boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- 2. Müşteri ve hizmet
-- ---------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  tax_office text,
  tax_number text,
  client_type_id uuid references public.client_types (id),
  client_source_id uuid references public.client_sources (id),
  owner_id uuid references public.profiles (id),
  email text,
  phone text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  full_name text not null,
  title text,
  email text,
  phone text,
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- Müşterinin aldığı hizmet. Para bilgisi (tutar, hesap türü) bu satırda DURMAZ;
-- hizmeti gören ekip üyesi fiyatı ve faturalı/faturasız ayrımını göremesin diye
-- ikisi de client_service_prices tablosundadır.
create table public.client_services (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  service_id uuid not null references public.services (id),
  name text,
  start_date date not null,
  end_date date,
  billing_period text not null check (billing_period in ('monthly', 'one_time', 'yearly', 'custom')),
  period_months integer check (period_months > 0),
  owner_id uuid references public.profiles (id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint client_services_dates check (end_date is null or end_date >= start_date),
  constraint client_services_custom_period check ((billing_period = 'custom') = (period_months is not null))
);

-- Tarihli fiyat. Satır değişmez; fiyat ya da hesap türü değişince yeni tarihli satır eklenir.
-- amount_includes_vat, satır girildiği andaki prices_include_vat ayarından alınır;
-- ayar sonradan değişse de eski satırların anlamı değişmez.
create table public.client_service_prices (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  valid_from date not null,
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'TRY',
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  vat_rate numeric(5,2) not null default 20 check (vat_rate between 0 and 100),
  amount_includes_vat boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  -- Şimdilik yalnızca TL. Döviz eklenince bu kısıt kaldırılır; tablo değişmez.
  constraint client_service_prices_currency_try check (currency = 'TRY'),
  constraint client_service_prices_uninvoiced_no_vat check (account_kind = 'invoiced' or vat_rate = 0)
);

create table public.client_service_members (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  profile_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (client_service_id, profile_id)
);

-- Durdurma aralığı: paused_from dahil, resumed_on hariç. resumed_on boşsa hâlâ durdurulmuş.
create table public.client_service_pauses (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  paused_from date not null,
  resumed_on date,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint client_service_pauses_dates check (resumed_on is null or resumed_on > paused_from),
  -- Aynı hizmetin durdurma aralıkları çakışamaz.
  constraint client_service_pauses_no_overlap exclude using gist (
    client_service_id with =,
    daterange(paused_from, resumed_on, '[)') with &&
  ) where (archived_at is null)
);

-- Hosting hizmetinin ek bilgisi. Maliyet burada durmaz; Aşama 3'te tedarikçi tablolarından geçer.
create table public.hosting_details (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null unique references public.client_services (id),
  domain text not null,
  provider text,
  renewal_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- 3. Satış
-- ---------------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  email text,
  phone text,
  source_id uuid references public.client_sources (id),
  stage_id uuid not null references public.lead_stages (id),
  owner_id uuid references public.profiles (id),
  client_id uuid references public.clients (id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id),
  kind text not null check (kind in ('call', 'meeting', 'email', 'note')),
  occurred_at timestamptz not null default now(),
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.lead_services (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id),
  service_id uuid not null references public.services (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (lead_id, service_id)
);

-- Teklif. Durum elle yazılmaz: kazanıldı / kaybedildi tarihlerinden ve gönderilmiş sürümden türetilir.
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  lead_id uuid references public.leads (id),
  client_id uuid references public.clients (id),
  title text not null,
  owner_id uuid references public.profiles (id),
  notes text,
  won_at timestamptz,
  won_revision_id uuid,
  lost_at timestamptz,
  lost_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint offers_has_party check (lead_id is not null or client_id is not null),
  constraint offers_single_outcome check (won_at is null or lost_at is null),
  constraint offers_won_has_revision check ((won_at is null) = (won_revision_id is null))
);

-- Teklifin her sürümü. sent_at dolunca sürüm ve kalemleri değişmez.
create table public.offer_revisions (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers (id),
  revision_no integer not null,
  valid_until date,
  notes text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (offer_id, revision_no)
);

alter table public.offers
  add constraint offers_won_revision_id_fkey foreign key (won_revision_id) references public.offer_revisions (id);

create table public.offer_revision_items (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.offer_revisions (id),
  service_id uuid references public.services (id),
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_amount numeric(14,2) not null check (unit_amount >= 0),
  currency text not null default 'TRY',
  vat_rate numeric(5,2) not null default 20 check (vat_rate between 0 and 100),
  billing_period text not null check (billing_period in ('monthly', 'one_time', 'yearly', 'custom')),
  period_months integer check (period_months > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint offer_revision_items_currency_try check (currency = 'TRY'),
  constraint offer_revision_items_custom_period check ((billing_period = 'custom') = (period_months is not null))
);

-- Proforma. Müşterisi olmayan kişiye de kesilebilir; alıcı bilgisi satırda durur.
-- issued_at dolunca proforma ve kalemleri değişmez.
create table public.proformas (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  client_id uuid references public.clients (id),
  offer_id uuid references public.offers (id),
  recipient_name text not null,
  recipient_tax_office text,
  recipient_tax_number text,
  recipient_address text,
  issue_date date not null default current_date,
  currency text not null default 'TRY',
  notes text,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint proformas_currency_try check (currency = 'TRY')
);

create table public.proforma_items (
  id uuid primary key default gen_random_uuid(),
  proforma_id uuid not null references public.proformas (id),
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_amount numeric(14,2) not null check (unit_amount >= 0),
  vat_rate numeric(5,2) not null default 20 check (vat_rate between 0 and 100),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

-- ---------------------------------------------------------------------------
-- 4. İndeksler
-- ---------------------------------------------------------------------------

create unique index client_types_name_key on public.client_types (lower(name)) where archived_at is null;
create unique index client_sources_name_key on public.client_sources (lower(name)) where archived_at is null;
create unique index service_categories_name_key on public.service_categories (lower(name)) where archived_at is null;
create unique index lead_stages_name_key on public.lead_stages (lower(name)) where archived_at is null;
create index services_category_id_idx on public.services (category_id);
create index clients_name_idx on public.clients (lower(name));
create index clients_tax_number_idx on public.clients (tax_number) where tax_number is not null;
create index clients_client_type_id_idx on public.clients (client_type_id);
create index clients_client_source_id_idx on public.clients (client_source_id);
create index clients_owner_id_idx on public.clients (owner_id);
create index client_contacts_client_id_idx on public.client_contacts (client_id);
create index client_services_client_id_idx on public.client_services (client_id);
create index client_services_service_id_idx on public.client_services (service_id);
create index client_services_owner_id_idx on public.client_services (owner_id);
-- Bir hizmetin aynı tarihte tek geçerli fiyatı olur.
create unique index client_service_prices_valid_from_key
  on public.client_service_prices (client_service_id, valid_from) where archived_at is null;
create index client_service_members_profile_id_idx on public.client_service_members (profile_id);
create index leads_stage_id_idx on public.leads (stage_id);
create index leads_owner_id_idx on public.leads (owner_id);
create index leads_source_id_idx on public.leads (source_id);
create index leads_client_id_idx on public.leads (client_id);
create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);
create index lead_services_service_id_idx on public.lead_services (service_id);
create index offers_lead_id_idx on public.offers (lead_id);
create index offers_client_id_idx on public.offers (client_id);
create index offers_owner_id_idx on public.offers (owner_id);
create index offers_won_revision_id_idx on public.offers (won_revision_id);
create index offer_revision_items_revision_idx on public.offer_revision_items (revision_id, sort_order);
create index offer_revision_items_service_id_idx on public.offer_revision_items (service_id);
create index proformas_client_id_idx on public.proformas (client_id);
create index proformas_offer_id_idx on public.proformas (offer_id);
create index proforma_items_proforma_idx on public.proforma_items (proforma_id, sort_order);

-- ---------------------------------------------------------------------------
-- 5. Yetki fonksiyonları
-- ---------------------------------------------------------------------------

-- Oturumdaki kullanıcı bu hizmetin ekibinde mi?
create function private.is_service_member(p_client_service_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_service_members m
    where m.client_service_id = p_client_service_id
      and m.profile_id = (select auth.uid())
  ) and private.is_active_user();
$$;

-- Oturumdaki kullanıcı bu müşterinin herhangi bir hizmetinin ekibinde mi?
create function private.is_client_member(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_service_members m
    join public.client_services cs on cs.id = m.client_service_id
    where cs.client_id = p_client_id
      and m.profile_id = (select auth.uid())
  ) and private.is_active_user();
$$;

-- ---------------------------------------------------------------------------
-- 6. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- İşlem kaydı: satır faturasızsa kaydı yalnızca finance.uninvoiced sahibi görür.
-- Bu kural account_kind sütunu olan her tabloda (Aşama 3 ve 4 dahil) kendiliğinden işler.
create or replace function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_permission text;
begin
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    v_new := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' and (v_old - 'updated_at') = (v_new - 'updated_at') then
    return null;
  end if;

  if 'uninvoiced' in (v_old ->> 'account_kind', v_new ->> 'account_kind') then
    v_permission := 'finance.uninvoiced';
  elsif tg_nargs > 0 then
    v_permission := nullif(tg_argv[0], '');
  end if;

  insert into public.activity_logs (actor_id, action, table_name, record_id, old_data, new_data, required_permission)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id')::uuid,
    v_old,
    v_new,
    v_permission
  );
  return null;
end;
$$;

-- Kilit sütunu (ilk değer) doluysa satır değiştirilemez ve silinemez.
create function private.reject_if_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if to_jsonb(old) ->> tg_argv[0] is not null then
    raise exception '% kaydı kesinleşmiş; değiştirilemez', tg_table_name using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Üst kayıt kilitliyse alt satır eklenemez, değiştirilemez, silinemez.
-- Değerler: üst tablo, alt tablodaki yabancı anahtar sütunu, üst tablodaki kilit sütunu.
create function private.reject_if_parent_locked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_id uuid;
  v_locked boolean;
begin
  v_parent_id := (to_jsonb(case when tg_op = 'DELETE' then old else new end) ->> tg_argv[1])::uuid;
  execute format('select %I is not null from public.%I where id = $1', tg_argv[2], tg_argv[0])
    into v_locked using v_parent_id;
  if v_locked then
    raise exception '% kesinleşmiş bir kayda bağlı; değiştirilemez', tg_table_name using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Fiyat satırı: amount_includes_vat verilmediyse ayardan alınır. Ayar seçilmemişse fiyat girilemez.
create function private.set_price_vat_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting jsonb;
begin
  if new.account_kind = 'uninvoiced' then
    -- Faturasız kayıtta KDV yoktur; tutar olduğu gibidir.
    new.amount_includes_vat := true;
    return new;
  end if;
  if new.amount_includes_vat is null then
    select value into v_setting from public.app_settings where key = 'prices_include_vat';
    if v_setting is null or jsonb_typeof(v_setting) <> 'boolean' then
      raise exception 'Fiyat girmeden önce ayarlardan fiyatların KDV dahil mi hariç mi girileceğini seçin'
        using errcode = 'P0001';
    end if;
    new.amount_includes_vat := v_setting::boolean;
  end if;
  return new;
end;
$$;

-- Belge numarası: önek-yıl-sıra (ör. TKL-2026-0001). İlk değer belge türüdür.
create function private.set_document_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := tg_argv[0];
  v_year integer := extract(year from (now() at time zone 'Europe/Istanbul'))::integer;
  v_format jsonb;
  v_number integer;
begin
  select value -> v_key into v_format from public.app_settings where key = 'document_numbering';
  v_number := private.next_document_number(v_key, v_year);
  new.number := coalesce(v_format ->> 'prefix', upper(v_key))
    || '-' || v_year
    || '-' || lpad(v_number::text, coalesce((v_format ->> 'digits')::integer, 4), '0');
  return new;
end;
$$;

-- Teklif sürüm numarası sırayla verilir.
create function private.set_offer_revision_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Aynı teklife eşzamanlı iki sürüm açılırsa sıra bozulmasın.
  perform 1 from public.offers where id = new.offer_id for update;
  select coalesce(max(revision_no), 0) + 1 into new.revision_no
  from public.offer_revisions where offer_id = new.offer_id;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Görünümler (durumlar kayıtlardan türetilir; RLS görünümü okuyan kişiye göre uygulanır)
-- ---------------------------------------------------------------------------

create view public.client_service_statuses with (security_invoker = true) as
select
  cs.id as client_service_id,
  case
    when cs.archived_at is not null then 'archived'
    when cs.start_date > current_date then 'upcoming'
    when cs.end_date is not null and cs.end_date < current_date then 'ended'
    when exists (
      select 1 from public.client_service_pauses p
      where p.client_service_id = cs.id
        and p.archived_at is null
        and p.paused_from <= current_date
        and (p.resumed_on is null or p.resumed_on > current_date)
    ) then 'paused'
    else 'active'
  end as status
from public.client_services cs;

create view public.client_service_current_prices with (security_invoker = true) as
select distinct on (p.client_service_id)
  p.client_service_id, p.id as price_id, p.valid_from, p.amount, p.currency,
  p.account_kind, p.vat_rate, p.amount_includes_vat
from public.client_service_prices p
where p.archived_at is null and p.valid_from <= current_date
order by p.client_service_id, p.valid_from desc;

create view public.offer_statuses with (security_invoker = true) as
select
  o.id as offer_id,
  case
    when o.won_at is not null then 'won'
    when o.lost_at is not null then 'lost'
    when exists (select 1 from public.offer_revisions r where r.offer_id = o.id and r.sent_at is not null) then 'sent'
    else 'draft'
  end as status
from public.offers o;

-- ---------------------------------------------------------------------------
-- 8. Kazanılan teklifi müşteriye ve hizmetlere çevirme
-- ---------------------------------------------------------------------------

-- Çağıranın kendi yetkisiyle çalışır: teklifleri, müşterileri ve fiyatları yönetme izni olmayan çeviremez.
-- Hizmetler faturalı olarak açılır; hesap türünü sonradan yalnızca ortak değiştirebilir.
-- Katalogdaki bir hizmete bağlı olmayan kalemler hizmete dönüşmez ve sayısı sonuçta bildirilir.
create function public.convert_offer(p_offer_id uuid, p_revision_id uuid, p_start_date date)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_offer public.offers;
  v_revision public.offer_revisions;
  v_lead public.leads;
  v_client_id uuid;
  v_client_created boolean := false;
  v_item public.offer_revision_items;
  v_service_id uuid;
  v_won_stage uuid;
  v_created integer := 0;
  v_skipped integer := 0;
begin
  select * into v_offer from public.offers where id = p_offer_id for update;
  if not found then
    raise exception 'Teklif bulunamadı' using errcode = 'P0002';
  end if;
  if v_offer.won_at is not null or v_offer.lost_at is not null then
    raise exception 'Teklif zaten sonuçlanmış' using errcode = 'P0001';
  end if;

  select * into v_revision from public.offer_revisions where id = p_revision_id and offer_id = p_offer_id;
  if not found then
    raise exception 'Teklif sürümü bulunamadı' using errcode = 'P0002';
  end if;
  if v_revision.sent_at is null then
    raise exception 'Yalnızca gönderilmiş sürüm kazanılabilir' using errcode = 'P0001';
  end if;

  v_client_id := v_offer.client_id;
  if v_offer.lead_id is not null then
    select * into v_lead from public.leads where id = v_offer.lead_id for update;
    v_client_id := coalesce(v_client_id, v_lead.client_id);
  end if;

  if v_client_id is null then
    insert into public.clients (name, email, phone, client_source_id, owner_id)
    values (v_lead.name, v_lead.email, v_lead.phone, v_lead.source_id, v_lead.owner_id)
    returning id into v_client_id;
    v_client_created := true;
    if coalesce(v_lead.contact_name, '') <> '' then
      insert into public.client_contacts (client_id, full_name, email, phone, is_primary)
      values (v_client_id, v_lead.contact_name, v_lead.email, v_lead.phone, true);
    end if;
  end if;

  if v_offer.lead_id is not null then
    select id into v_won_stage from public.lead_stages
    where outcome = 'won' and archived_at is null order by sort_order limit 1;
    update public.leads
    set client_id = v_client_id, stage_id = coalesce(v_won_stage, stage_id)
    where id = v_offer.lead_id;
  end if;

  for v_item in
    select * from public.offer_revision_items where revision_id = p_revision_id order by sort_order, created_at
  loop
    if v_item.service_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.client_services (client_id, service_id, start_date, billing_period, period_months, owner_id, notes)
    values (v_client_id, v_item.service_id, p_start_date, v_item.billing_period, v_item.period_months, v_offer.owner_id, v_item.description)
    returning id into v_service_id;
    insert into public.client_service_prices (client_service_id, valid_from, amount, currency, account_kind, vat_rate)
    values (v_service_id, p_start_date, round(v_item.quantity * v_item.unit_amount, 2), v_item.currency, 'invoiced', v_item.vat_rate);
    v_created := v_created + 1;
  end loop;

  update public.offers
  set client_id = v_client_id, won_at = now(), won_revision_id = p_revision_id
  where id = p_offer_id;

  return jsonb_build_object(
    'client_id', v_client_id,
    'client_created', v_client_created,
    'services_created', v_created,
    'items_skipped', v_skipped
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Başlangıç verisi
-- ---------------------------------------------------------------------------

insert into public.lead_stages (name, sort_order, outcome) values
  ('Yeni', 10, 'open'),
  ('Görüşülüyor', 20, 'open'),
  ('Teklif verildi', 30, 'open'),
  ('Kazanıldı', 40, 'won'),
  ('Kaybedildi', 50, 'lost');

insert into public.permissions (key, section, description) values
  ('clients.view', 'Müşteri', 'Bütün müşterileri ve hizmetlerini görme (ekip üyesi yalnızca atandığı hizmetleri görür)'),
  ('clients.manage', 'Müşteri', 'Müşteri, yetkili ve hizmet ekleme, düzenleme, durdurma'),
  ('prices.view', 'Müşteri', 'Hizmet fiyatlarını görme'),
  ('prices.manage', 'Müşteri', 'Hizmet fiyatı girme'),
  ('finance.uninvoiced', 'Para', 'Faturasız kayıtları görme ve girme'),
  ('sales.view', 'Satış', 'Lead, teklif ve proformaları görme'),
  ('sales.manage', 'Satış', 'Lead, teklif ve proforma ekleme, düzenleme, teklifi müşteriye çevirme');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('partner', 'clients.view'), ('partner', 'clients.manage'), ('partner', 'prices.view'), ('partner', 'prices.manage'),
  ('partner', 'finance.uninvoiced'), ('partner', 'sales.view'), ('partner', 'sales.manage'),
  ('manager', 'clients.view'), ('manager', 'clients.manage'), ('manager', 'prices.view'), ('manager', 'prices.manage'),
  ('manager', 'sales.view'), ('manager', 'sales.manage'),
  ('accounting', 'clients.view'), ('accounting', 'prices.view'),
  ('sales', 'clients.view'), ('sales', 'clients.manage'), ('sales', 'prices.view'), ('sales', 'prices.manage'),
  ('sales', 'sales.view'), ('sales', 'sales.manage'),
  ('operations', 'clients.view')
) as m (role_key, permission_key)
join public.roles r on r.key = m.role_key
join public.permissions p on p.key = m.permission_key;

-- ---------------------------------------------------------------------------
-- 10. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'client_types', 'client_sources', 'service_categories', 'lead_stages', 'services',
    'clients', 'client_contacts', 'client_services', 'client_service_prices', 'client_service_members',
    'client_service_pauses', 'hosting_details', 'leads', 'lead_activities', 'lead_services',
    'offers', 'offer_revisions', 'offer_revision_items', 'proformas', 'proforma_items'
  ] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
    -- Fiyat satırlarının işlem kaydını yalnızca fiyat görebilenler görür.
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
       for each row execute function private.log_activity(%L)',
      t, case when t = 'client_service_prices' then 'prices.view' else '' end);
  end loop;
end;
$$;

create trigger set_price_vat_mode before insert on public.client_service_prices
  for each row execute function private.set_price_vat_mode();

create trigger set_document_number before insert on public.offers
  for each row execute function private.set_document_number('offer');
create trigger set_document_number before insert on public.proformas
  for each row execute function private.set_document_number('proforma');

create trigger set_offer_revision_no before insert on public.offer_revisions
  for each row execute function private.set_offer_revision_no();

create trigger reject_if_locked before update or delete on public.offer_revisions
  for each row execute function private.reject_if_locked('sent_at');
create trigger reject_if_parent_locked before insert or update or delete on public.offer_revision_items
  for each row execute function private.reject_if_parent_locked('offer_revisions', 'revision_id', 'sent_at');

create trigger reject_if_locked before update or delete on public.proformas
  for each row execute function private.reject_if_locked('issued_at');
create trigger reject_if_parent_locked before insert or update or delete on public.proforma_items
  for each row execute function private.reject_if_parent_locked('proformas', 'proforma_id', 'issued_at');

-- ---------------------------------------------------------------------------
-- 11. RLS kuralları
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'client_types', 'client_sources', 'service_categories', 'lead_stages', 'services',
    'clients', 'client_contacts', 'client_services', 'client_service_prices', 'client_service_members',
    'client_service_pauses', 'hosting_details', 'leads', 'lead_activities', 'lead_services',
    'offers', 'offer_revisions', 'offer_revision_items', 'proformas', 'proforma_items'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Listeler ve katalog: herkes okur, settings.manage yönetir.
  foreach t in array array['client_types', 'client_sources', 'service_categories', 'lead_stages', 'services'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using ((select private.is_active_user()))', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check ((select private.has_permission(''settings.manage'')))', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using ((select private.has_permission(''settings.manage'')))
       with check ((select private.has_permission(''settings.manage'')))', t || '_update', t);
  end loop;

  -- Satış: sales.view okur, sales.manage yazar.
  foreach t in array array[
    'leads', 'lead_activities', 'lead_services', 'offers', 'offer_revisions', 'offer_revision_items',
    'proformas', 'proforma_items'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using ((select private.has_permission(''sales.view'')))', t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check ((select private.has_permission(''sales.manage'')))', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using ((select private.has_permission(''sales.manage'')))
       with check ((select private.has_permission(''sales.manage'')))', t || '_update', t);
  end loop;

  -- Silinebilen satış satırları: lead'in ilgilendiği hizmet ve kesinleşmemiş belgelerin kalemleri.
  foreach t in array array['lead_services', 'offer_revision_items', 'proforma_items'] loop
    execute format(
      'create policy %I on public.%I for delete to authenticated
       using ((select private.has_permission(''sales.manage'')))', t || '_delete', t);
  end loop;

  -- Hizmete bağlı tablolar: clients.view sahibi hepsini, ekip üyesi atandığı hizmetinkini görür.
  foreach t in array array['client_service_members', 'client_service_pauses', 'hosting_details'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using ((select private.has_permission(''clients.view'')) or private.is_service_member(client_service_id))',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check ((select private.has_permission(''clients.manage'')))', t || '_insert', t);
  end loop;
  foreach t in array array['client_service_pauses', 'hosting_details'] loop
    execute format(
      'create policy %I on public.%I for update to authenticated
       using ((select private.has_permission(''clients.manage'')))
       with check ((select private.has_permission(''clients.manage'')))', t || '_update', t);
  end loop;
end;
$$;

create policy client_service_members_delete on public.client_service_members for delete to authenticated
  using ((select private.has_permission('clients.manage')));

create policy clients_select on public.clients for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_client_member(id));
create policy clients_insert on public.clients for insert to authenticated
  with check ((select private.has_permission('clients.manage')));
create policy clients_update on public.clients for update to authenticated
  using ((select private.has_permission('clients.manage')))
  with check ((select private.has_permission('clients.manage')));

create policy client_contacts_select on public.client_contacts for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy client_contacts_insert on public.client_contacts for insert to authenticated
  with check ((select private.has_permission('clients.manage')));
create policy client_contacts_update on public.client_contacts for update to authenticated
  using ((select private.has_permission('clients.manage')))
  with check ((select private.has_permission('clients.manage')));

create policy client_services_select on public.client_services for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_service_member(id));
create policy client_services_insert on public.client_services for insert to authenticated
  with check ((select private.has_permission('clients.manage')));
create policy client_services_update on public.client_services for update to authenticated
  using ((select private.has_permission('clients.manage')))
  with check ((select private.has_permission('clients.manage')));

-- Fiyatlar: ayrı izin ister. Faturasız satırı yalnızca finance.uninvoiced sahibi görür ve girer.
create policy client_service_prices_select on public.client_service_prices for select to authenticated
  using ((select private.has_permission('prices.view'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));
create policy client_service_prices_insert on public.client_service_prices for insert to authenticated
  with check ((select private.has_permission('prices.manage'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));
create policy client_service_prices_update on public.client_service_prices for update to authenticated
  using ((select private.has_permission('prices.manage'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))))
  with check ((select private.has_permission('prices.manage'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));

-- ---------------------------------------------------------------------------
-- 12. İzinler
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function public.convert_offer(uuid, uuid, date) to authenticated;

do $$
declare
  r record;
begin
  -- Tablo, eklenebilen sütunlar, değiştirilebilen sütunlar, silinebilir mi.
  -- Sayılmayan sütunlar (id, tarihler, created_by, belge numarası, sürüm numarası) istemciye kapalıdır.
  for r in
    select * from (values
      ('client_types', 'name, sort_order', 'name, sort_order, archived_at', false),
      ('client_sources', 'name, sort_order', 'name, sort_order, archived_at', false),
      ('service_categories', 'name, sort_order', 'name, sort_order, archived_at', false),
      ('lead_stages', 'name, sort_order, outcome', 'name, sort_order, outcome, archived_at', false),
      ('services', 'category_id, name, description, default_billing_period, default_vat_rate, is_hosting',
                   'category_id, name, description, default_billing_period, default_vat_rate, is_hosting, archived_at', false),
      ('clients', 'name, legal_name, tax_office, tax_number, client_type_id, client_source_id, owner_id, email, phone, address, notes',
                  'name, legal_name, tax_office, tax_number, client_type_id, client_source_id, owner_id, email, phone, address, notes, archived_at', false),
      ('client_contacts', 'client_id, full_name, title, email, phone, is_primary, notes',
                          'full_name, title, email, phone, is_primary, notes, archived_at', false),
      ('client_services', 'client_id, service_id, name, start_date, end_date, billing_period, period_months, owner_id, notes',
                          'name, start_date, end_date, billing_period, period_months, owner_id, notes, archived_at', false),
      ('client_service_prices', 'client_service_id, valid_from, amount, currency, account_kind, vat_rate', 'archived_at', false),
      ('client_service_members', 'client_service_id, profile_id', null, true),
      ('client_service_pauses', 'client_service_id, paused_from, resumed_on, reason', 'paused_from, resumed_on, reason, archived_at', false),
      ('hosting_details', 'client_service_id, domain, provider, renewal_date, notes', 'domain, provider, renewal_date, notes, archived_at', false),
      ('leads', 'name, contact_name, email, phone, source_id, stage_id, owner_id, client_id, notes',
                'name, contact_name, email, phone, source_id, stage_id, owner_id, client_id, notes, archived_at', false),
      ('lead_activities', 'lead_id, kind, occurred_at, body', 'kind, occurred_at, body, archived_at', false),
      ('lead_services', 'lead_id, service_id', null, true),
      ('offers', 'lead_id, client_id, title, owner_id, notes',
                 'client_id, title, owner_id, notes, won_at, won_revision_id, lost_at, lost_reason, archived_at', false),
      ('offer_revisions', 'offer_id, valid_until, notes', 'valid_until, notes, sent_at', false),
      ('offer_revision_items', 'revision_id, service_id, description, quantity, unit_amount, currency, vat_rate, billing_period, period_months, sort_order',
                               'service_id, description, quantity, unit_amount, vat_rate, billing_period, period_months, sort_order', true),
      ('proformas', 'client_id, offer_id, recipient_name, recipient_tax_office, recipient_tax_number, recipient_address, issue_date, notes',
                    'client_id, recipient_name, recipient_tax_office, recipient_tax_number, recipient_address, issue_date, notes, issued_at, archived_at', false),
      ('proforma_items', 'proforma_id, description, quantity, unit_amount, vat_rate, sort_order',
                         'description, quantity, unit_amount, vat_rate, sort_order', true)
    ) as g (tbl, ins, upd, del)
  loop
    execute format('revoke all on public.%I from authenticated', r.tbl);
    execute format('grant select on public.%I to authenticated', r.tbl);
    execute format('grant insert (%s) on public.%I to authenticated', r.ins, r.tbl);
    if r.upd is not null then
      execute format('grant update (%s) on public.%I to authenticated', r.upd, r.tbl);
    end if;
    if r.del then
      execute format('grant delete on public.%I to authenticated', r.tbl);
    end if;
  end loop;
end;
$$;

revoke all on public.client_service_statuses, public.client_service_current_prices, public.offer_statuses from authenticated;
grant select on public.client_service_statuses, public.client_service_current_prices, public.offer_statuses to authenticated;
