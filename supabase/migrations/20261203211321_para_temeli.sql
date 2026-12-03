-- Aşama 3: para temeli.
-- Kasa, kasa defteri, transfer, alacak, fatura, tahsilat, gider ve hizmet dışı gelir.
-- Tasarım: docs/VERI-TASARIMI.md, bölüm 5.
--
-- Temel kurallar:
--   * Kasaya giren ve çıkan her kuruş ledger_entries tablosunda bir satırdır; bakiye bu satırların toplamıdır.
--   * Defter satırını istemci yazamaz. Tahsilat, gider, gelir ve transfer kaydı eklenince satır kendiliğinden düşer.
--   * Defter satırı değişmez ve silinmez. İptal, ters satırla yapılır.
--   * Kapalı aya tarihli hiçbir satır eklenemez.
--   * Faturasız kayıtları yalnızca finance.uninvoiced izni olan görür ve girer.
--   * Tutarlar KDV dahil izlenir; KDV'siz tutar ve KDV ayrıca saklanır.

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('bank', 'cash', 'card')),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  currency text not null default 'TRY' check (currency = 'TRY'),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index accounts_name_key on public.accounts (lower(name)) where archived_at is null;

-- Ay: yalnızca kapatılınca satırı olur. Kapatma ve yeniden açma Aşama 4'te eklenir.
create table public.periods (
  month date primary key check (extract(day from month) = 1),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id),
  entry_date date not null,
  -- Artı giriş, eksi çıkış.
  amount numeric(14,2) not null check (amount <> 0),
  currency text not null default 'TRY',
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  entry_type text not null check (entry_type in (
    'payment', 'expense', 'other_income', 'transfer',
    'vendor_payment', 'payroll_payment', 'profit_payout', 'opening', 'adjustment')),
  source_table text not null,
  source_id uuid not null,
  -- Bu satır hangi satırın tersi. Bir satırın en fazla bir tersi olur.
  reverses_id uuid unique references public.ledger_entries (id),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index ledger_entries_account_date_idx on public.ledger_entries (account_id, entry_date);
create index ledger_entries_source_idx on public.ledger_entries (source_table, source_id);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  from_account_id uuid not null references public.accounts (id),
  to_account_id uuid not null references public.accounts (id),
  transfer_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  -- İki kasadan biri faturasızsa doğrudur; tetikleyici doldurur.
  involves_uninvoiced boolean not null default false,
  description text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint transfers_different_accounts check (from_account_id <> to_account_id)
);

-- Alacak. Hizmet dönemi için üretilir ya da elle girilir.
create table public.receivables (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  client_service_id uuid references public.client_services (id),
  source text not null default 'manual' check (source in ('service_period', 'manual')),
  -- Alacağın ait olduğu ay (ayın ilk günü).
  period_month date not null check (extract(day from period_month) = 1),
  period_start date,
  period_end date,
  due_date date not null,
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  net_amount numeric(14,2) not null check (net_amount >= 0),
  vat_rate numeric(5,2) not null default 0 check (vat_rate between 0 and 100),
  vat_amount numeric(14,2) not null default 0,
  gross_amount numeric(14,2) not null default 0,
  currency text not null default 'TRY' check (currency = 'TRY'),
  description text,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint receivables_uninvoiced_no_vat check (account_kind = 'invoiced' or vat_rate = 0),
  constraint receivables_service_period check (source = 'manual' or client_service_id is not null)
);
-- Kural 1: bir hizmet için aynı aya iki dönem alacağı üretilemez.
create unique index receivables_service_period_key
  on public.receivables (client_service_id, period_month)
  where source = 'service_period' and cancelled_at is null;
create index receivables_client_idx on public.receivables (client_id);
create index receivables_due_idx on public.receivables (due_date) where cancelled_at is null;

-- Fatura: numara dışarıdaki (e-fatura) belgenin numarasıdır. Tutarı bağlı alacaklardan gelir.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  number text not null check (length(trim(number)) > 0),
  issue_date date not null,
  notes text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index invoices_number_key on public.invoices (number) where cancelled_at is null;

create table public.invoice_receivables (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id),
  -- Bir alacak en fazla bir faturaya bağlanır.
  receivable_id uuid not null unique references public.receivables (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index invoice_receivables_invoice_idx on public.invoice_receivables (invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  account_id uuid not null references public.accounts (id),
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index payments_client_idx on public.payments (client_id);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  receivable_id uuid not null references public.receivables (id),
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (payment_id, receivable_id)
);
create index payment_allocations_receivable_idx on public.payment_allocations (receivable_id);

-- Tahsilat takibi: arama, ödeme sözü, not.
create table public.collection_activities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  receivable_id uuid references public.receivables (id),
  kind text not null check (kind in ('call', 'promise', 'note')),
  body text not null check (length(trim(body)) > 0),
  promised_date date,
  occurred_at timestamptz not null default now(),
  account_kind text not null default 'invoiced' check (account_kind in ('invoiced', 'uninvoiced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index collection_activities_client_idx on public.collection_activities (client_id);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index expense_categories_name_key on public.expense_categories (lower(name)) where archived_at is null;

-- Gider: kasadan çıkan tutar (KDV dahil). İçindeki KDV isteğe bağlı olarak ayrıca yazılır.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.expense_categories (id),
  account_id uuid not null references public.accounts (id),
  expense_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  vat_amount numeric(14,2) not null default 0 check (vat_amount >= 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  description text not null check (length(trim(description)) > 0),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint expenses_vat_within_amount check (vat_amount <= amount)
);
create index expenses_date_idx on public.expenses (expense_date);

-- Hizmet dışı gelir.
create table public.other_incomes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id),
  income_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  description text not null check (length(trim(description)) > 0),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

-- ---------------------------------------------------------------------------
-- 2. Yardımcı fonksiyonlar
-- ---------------------------------------------------------------------------

create function private.today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Istanbul')::date;
$$;

create function private.is_period_closed(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.periods
    where month = date_trunc('month', p_date)::date and closed_at is not null
  );
$$;

-- Deftere satır yazar. Yalnızca tetikleyiciler ve sunucu fonksiyonları çağırır.
create function private.post_ledger(
  p_account_id uuid, p_date date, p_amount numeric, p_type text,
  p_source_table text, p_source_id uuid, p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.ledger_entries (account_id, entry_date, amount, entry_type, source_table, source_id, description, account_kind)
  select p_account_id, p_date, p_amount, p_type, p_source_table, p_source_id, p_description, a.account_kind
  from public.accounts a where a.id = p_account_id
  returning id into v_id;
  if v_id is null then
    raise exception 'Kasa bulunamadı' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

-- Bir kaydın deftere düşen bütün satırlarını ters satırla geri alır.
-- Ters satır, özgün satırın ayı açıksa aynı tarihe, kapalıysa bugüne yazılır.
create function private.reverse_ledger(p_source_table text, p_source_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
begin
  for e in
    select l.* from public.ledger_entries l
    where l.source_table = p_source_table and l.source_id = p_source_id
      and l.reverses_id is null
      and not exists (select 1 from public.ledger_entries r where r.reverses_id = l.id)
  loop
    insert into public.ledger_entries
      (account_id, entry_date, amount, entry_type, source_table, source_id, reverses_id, description, account_kind)
    values (
      e.account_id,
      case when private.is_period_closed(e.entry_date) then private.today() else e.entry_date end,
      -e.amount, e.entry_type, e.source_table, e.source_id, e.id,
      'İptal: ' || coalesce(nullif(trim(p_reason), ''), coalesce(e.description, '')),
      e.account_kind
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- Defter satırı: hesap türü ve para birimi kasadan alınır (kural 7), kapalı aya yazılamaz (kural 5).
create function private.prepare_ledger_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.accounts;
begin
  select * into v_account from public.accounts where id = new.account_id;
  if not found then
    raise exception 'Kasa bulunamadı' using errcode = 'P0002';
  end if;
  new.account_kind := v_account.account_kind;
  new.currency := v_account.currency;
  if private.is_period_closed(new.entry_date) then
    raise exception '% ayı kapalı; bu aya para kaydı girilemez', to_char(new.entry_date, 'MM.YYYY')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Tahsilat, gider ve gelir: hesap türü seçilen kasadan alınır; kapalı ya da arşivli kasaya kayıt girilemez.
create function private.set_kind_from_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account public.accounts;
begin
  select * into v_account from public.accounts where id = new.account_id;
  if not found then
    raise exception 'Kasa bulunamadı' using errcode = 'P0002';
  end if;
  if not v_account.is_active or v_account.archived_at is not null then
    raise exception '% kasası kullanımda değil', v_account.name using errcode = 'P0001';
  end if;
  new.account_kind := v_account.account_kind;
  return new;
end;
$$;

-- Kayıt eklenince deftere satır düşer; iptal edilince (voided_at dolunca) ters satır düşer.
-- Değerler: defter türü, işaret (1 giriş, -1 çıkış), tarih sütunu.
create function private.post_source_ledger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
begin
  if tg_op = 'INSERT' then
    perform private.post_ledger(
      new.account_id,
      (v_row ->> tg_argv[2])::date,
      tg_argv[1]::integer * new.amount,
      tg_argv[0], tg_table_name, new.id,
      coalesce(v_row ->> 'description', v_row ->> 'notes'));
  elsif old.voided_at is null and new.voided_at is not null then
    perform private.reverse_ledger(tg_table_name, new.id, new.void_reason);
  end if;
  return null;
end;
$$;

-- Transfer: kasalar farklı, para birimi aynı olmalı. Hesap türleri farklıysa faturasız iznini RLS ister.
create function private.prepare_transfer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.accounts;
  v_to public.accounts;
begin
  select * into v_from from public.accounts where id = new.from_account_id;
  select * into v_to from public.accounts where id = new.to_account_id;
  if v_from.id is null or v_to.id is null then
    raise exception 'Kasa bulunamadı' using errcode = 'P0002';
  end if;
  if not v_from.is_active or v_from.archived_at is not null or not v_to.is_active or v_to.archived_at is not null then
    raise exception 'Kullanımda olmayan kasayla transfer yapılamaz' using errcode = 'P0001';
  end if;
  if v_from.currency <> v_to.currency then
    raise exception 'Para birimi farklı kasalar arasında transfer yapılamaz' using errcode = 'P0001';
  end if;
  new.involves_uninvoiced := 'uninvoiced' in (v_from.account_kind, v_to.account_kind);
  return new;
end;
$$;

create function private.post_transfer_ledger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.post_ledger(new.from_account_id, new.transfer_date, -new.amount, 'transfer', 'transfers', new.id, new.description);
    perform private.post_ledger(new.to_account_id, new.transfer_date, new.amount, 'transfer', 'transfers', new.id, new.description);
  elsif old.voided_at is null and new.voided_at is not null then
    perform private.reverse_ledger('transfers', new.id, new.void_reason);
  end if;
  return null;
end;
$$;

-- Alacak: KDV ve toplam, KDV'siz tutar ile orandan hesaplanır. Faturasız alacakta KDV yoktur.
-- Tahsilat sayılmış ya da faturaya bağlanmış alacak iptal edilemez; tutarı tahsil edilenin altına inemez.
create function private.prepare_receivable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allocated numeric;
begin
  if tg_op = 'INSERT' then
    if new.client_service_id is not null and not exists (
      select 1 from public.client_services cs where cs.id = new.client_service_id and cs.client_id = new.client_id
    ) then
      raise exception 'Hizmet bu müşteriye ait değil' using errcode = 'P0001';
    end if;
  else
    if old.cancelled_at is not null then
      raise exception 'İptal edilmiş alacak değiştirilemez' using errcode = 'P0001';
    end if;
    select coalesce(sum(amount), 0) into v_allocated from public.payment_allocations where receivable_id = new.id;
    if new.cancelled_at is not null then
      if v_allocated > 0 then
        raise exception 'Tahsilat sayılmış alacak iptal edilemez; önce tahsilat eşleşmesini kaldırın' using errcode = 'P0001';
      end if;
      if exists (select 1 from public.invoice_receivables where receivable_id = new.id) then
        raise exception 'Faturaya bağlı alacak iptal edilemez; önce faturayı iptal edin' using errcode = 'P0001';
      end if;
    end if;
    if (new.net_amount, new.vat_rate) is distinct from (old.net_amount, old.vat_rate)
       and exists (select 1 from public.invoice_receivables where receivable_id = new.id) then
      raise exception 'Faturaya bağlı alacağın tutarı değiştirilemez' using errcode = 'P0001';
    end if;
  end if;

  if new.account_kind = 'uninvoiced' then
    new.vat_rate := 0;
  end if;
  new.vat_amount := round(new.net_amount * new.vat_rate / 100, 2);
  new.gross_amount := new.net_amount + new.vat_amount;

  if tg_op = 'UPDATE' and new.gross_amount < v_allocated then
    raise exception 'Alacak tutarı tahsil edilen tutarın (%) altına inemez', v_allocated using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Tahsilat eşleşmesi (kural 2 ve 3): alacağı ve tahsilatı aşamaz; müşteri ve hesap türü aynı olmalıdır.
create function private.prepare_payment_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_receivable public.receivables;
  v_sum numeric;
begin
  -- Eşzamanlı eşleşmeler toplamı aşmasın diye iki üst kayıt kilitlenir.
  select * into v_payment from public.payments where id = new.payment_id for update;
  select * into v_receivable from public.receivables where id = new.receivable_id for update;
  if v_payment.id is null or v_receivable.id is null then
    raise exception 'Tahsilat ya da alacak bulunamadı' using errcode = 'P0002';
  end if;
  if v_payment.voided_at is not null then
    raise exception 'İptal edilmiş tahsilat alacağa sayılamaz' using errcode = 'P0001';
  end if;
  if v_receivable.cancelled_at is not null then
    raise exception 'İptal edilmiş alacağa tahsilat sayılamaz' using errcode = 'P0001';
  end if;
  if v_payment.client_id <> v_receivable.client_id then
    raise exception 'Tahsilat ve alacak aynı müşteriye ait olmalı' using errcode = 'P0001';
  end if;
  if v_payment.account_kind <> v_receivable.account_kind then
    raise exception 'Faturalı alacağın tahsilatı faturasız kasaya, faturasız alacağınki faturalı kasaya yazılamaz'
      using errcode = 'P0001';
  end if;

  select coalesce(sum(amount), 0) into v_sum from public.payment_allocations
  where receivable_id = new.receivable_id and id <> new.id;
  if v_sum + new.amount > v_receivable.gross_amount then
    raise exception 'Alacağın kalanı % TL; daha fazlası sayılamaz', v_receivable.gross_amount - v_sum using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_sum from public.payment_allocations
  where payment_id = new.payment_id and id <> new.id;
  if v_sum + new.amount > v_payment.amount then
    raise exception 'Tahsilatın dağıtılmamış kısmı % TL; daha fazlası sayılamaz', v_payment.amount - v_sum using errcode = 'P0001';
  end if;

  new.account_kind := v_payment.account_kind;
  return new;
end;
$$;

-- İptal edilen tahsilatın eşleşmeleri kalkar; alacaklar yeniden açık görünür.
create function private.release_payment_allocations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.voided_at is null and new.voided_at is not null then
    delete from public.payment_allocations where payment_id = new.id;
  end if;
  return null;
end;
$$;

-- Fatura yalnızca aynı müşterinin, iptal edilmemiş, faturalı alacağına bağlanır.
create function private.prepare_invoice_receivable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices;
  v_receivable public.receivables;
begin
  select * into v_invoice from public.invoices where id = new.invoice_id;
  select * into v_receivable from public.receivables where id = new.receivable_id;
  if v_invoice.id is null or v_receivable.id is null then
    raise exception 'Fatura ya da alacak bulunamadı' using errcode = 'P0002';
  end if;
  if v_invoice.cancelled_at is not null then
    raise exception 'İptal edilmiş faturaya alacak bağlanamaz' using errcode = 'P0001';
  end if;
  if v_receivable.cancelled_at is not null then
    raise exception 'İptal edilmiş alacak faturaya bağlanamaz' using errcode = 'P0001';
  end if;
  if v_receivable.account_kind <> 'invoiced' then
    raise exception 'Faturasız alacağa fatura kesilemez' using errcode = 'P0001';
  end if;
  if v_receivable.client_id <> v_invoice.client_id then
    raise exception 'Fatura ve alacak aynı müşteriye ait olmalı' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- İptal edilen faturanın alacak bağları kalkar.
create function private.release_invoice_receivables()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.cancelled_at is null and new.cancelled_at is not null then
    delete from public.invoice_receivables where invoice_id = new.id;
  end if;
  return null;
end;
$$;

-- Tahsilat takibi: hesap türü alacaktan alınır; alacak müşteriye ait olmalıdır.
create function private.prepare_collection_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receivable public.receivables;
begin
  if new.receivable_id is null then
    new.account_kind := 'invoiced';
    return new;
  end if;
  select * into v_receivable from public.receivables where id = new.receivable_id;
  if v_receivable.id is null or v_receivable.client_id <> new.client_id then
    raise exception 'Alacak bu müşteriye ait değil' using errcode = 'P0001';
  end if;
  new.account_kind := v_receivable.account_kind;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Görünümler (durum ve bakiye hesaplanır; elle yazılmaz)
-- ---------------------------------------------------------------------------

create view public.account_balances with (security_invoker = true) as
select a.id as account_id, coalesce(sum(l.amount), 0)::numeric(14,2) as balance
from public.accounts a
left join public.ledger_entries l on l.account_id = a.id
group by a.id;

-- Kural 4: alacağın durumu hesaplanır.
create view public.receivable_balances with (security_invoker = true) as
select
  r.id as receivable_id,
  r.gross_amount,
  coalesce(p.allocated, 0)::numeric(14,2) as allocated_amount,
  (r.gross_amount - coalesce(p.allocated, 0))::numeric(14,2) as remaining_amount,
  case
    when r.cancelled_at is not null then 'cancelled'
    when coalesce(p.allocated, 0) >= r.gross_amount then 'paid'
    when r.due_date < (now() at time zone 'Europe/Istanbul')::date then 'overdue'
    when coalesce(p.allocated, 0) > 0 then 'partial'
    else 'pending'
  end as status
from public.receivables r
left join (
  select receivable_id, sum(amount) as allocated from public.payment_allocations group by receivable_id
) p on p.receivable_id = r.id;

-- Kural 3: tahsilatın dağıtılmayan kısmı müşterinin alacak bakiyesidir.
create view public.payment_balances with (security_invoker = true) as
select
  p.id as payment_id,
  coalesce(a.allocated, 0)::numeric(14,2) as allocated_amount,
  case when p.voided_at is not null then 0 else p.amount - coalesce(a.allocated, 0) end::numeric(14,2) as unallocated_amount
from public.payments p
left join (
  select payment_id, sum(amount) as allocated from public.payment_allocations group by payment_id
) a on a.payment_id = p.id;

create view public.invoice_totals with (security_invoker = true) as
select
  i.id as invoice_id,
  coalesce(sum(r.net_amount), 0)::numeric(14,2) as net_amount,
  coalesce(sum(r.vat_amount), 0)::numeric(14,2) as vat_amount,
  coalesce(sum(r.gross_amount), 0)::numeric(14,2) as gross_amount
from public.invoices i
left join public.invoice_receivables ir on ir.invoice_id = i.id
left join public.receivables r on r.id = ir.receivable_id
group by i.id;

-- ---------------------------------------------------------------------------
-- 5. Sunucu fonksiyonları
-- ---------------------------------------------------------------------------

-- Verilen ayın dönem alacaklarını üretir. Tekrar çalıştırılabilir; var olan alacak yeniden üretilmez.
--   * Aylık hizmet her ay; yıllık hizmet başlangıç ayının yıl dönümünde; özel dönem N ayda bir;
--     tek seferlik hizmet yalnızca başladığı ay alacak üretir.
--   * Ayın tamamında durdurulmuş hizmete alacak üretilmez.
--   * Fiyatı olmayan hizmet atlanır ve sayısı bildirilir.
--   * Hesap türü, KDV oranı ve tutar o gün geçerli fiyat satırından alınır.
-- Faturasız alacakları da üretir; onları yalnızca izni olan görür.
create function public.generate_receivables(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_created integer := 0;
  v_no_price integer := 0;
  v_paused integer := 0;
  s record;
  v_price public.client_service_prices;
  v_months integer;
  v_step integer;
  v_start date;
  v_net numeric;
begin
  if not private.has_permission('finance.manage') then
    raise exception 'Alacak üretmek için izniniz yok' using errcode = '42501';
  end if;
  if private.is_period_closed(v_month) then
    raise exception '% ayı kapalı; alacak üretilemez', to_char(v_month, 'MM.YYYY') using errcode = 'P0001';
  end if;

  for s in
    select cs.*, sv.name as service_name
    from public.client_services cs
    join public.services sv on sv.id = cs.service_id
    join public.clients c on c.id = cs.client_id
    where cs.archived_at is null and c.archived_at is null
      and cs.start_date <= v_month_end
      and (cs.end_date is null or cs.end_date >= v_month)
      and not exists (
        select 1 from public.receivables r
        where r.client_service_id = cs.id and r.period_month = v_month
          and r.source = 'service_period' and r.cancelled_at is null)
  loop
    v_months := (extract(year from v_month) - extract(year from s.start_date))::integer * 12
              + (extract(month from v_month) - extract(month from s.start_date))::integer;
    v_step := case s.billing_period
      when 'monthly' then 1
      when 'yearly' then 12
      when 'custom' then s.period_months
      else 0 end;
    if v_step = 0 then
      continue when v_months <> 0;
      v_step := 1;
    else
      continue when v_months % v_step <> 0;
    end if;

    v_start := greatest(v_month, s.start_date);
    if exists (
      select 1 from public.client_service_pauses p
      where p.client_service_id = s.id and p.archived_at is null
        and p.paused_from <= v_start and (p.resumed_on is null or p.resumed_on > v_month_end)
    ) then
      v_paused := v_paused + 1;
      continue;
    end if;

    select * into v_price from public.client_service_prices p
    where p.client_service_id = s.id and p.archived_at is null and p.valid_from <= v_month_end
    order by p.valid_from desc limit 1;
    if not found then
      v_no_price := v_no_price + 1;
      continue;
    end if;

    v_net := case when v_price.amount_includes_vat
      then round(v_price.amount / (1 + v_price.vat_rate / 100), 2)
      else v_price.amount end;

    insert into public.receivables
      (client_id, client_service_id, source, period_month, period_start, period_end, due_date,
       account_kind, net_amount, vat_rate, description)
    values (
      s.client_id, s.id, 'service_period', v_month, v_start,
      least((v_month + make_interval(months => v_step) - interval '1 day')::date, coalesce(s.end_date, 'infinity'::date)),
      v_start, v_price.account_kind, v_net, v_price.vat_rate,
      coalesce(nullif(trim(s.name), ''), s.service_name) || ' · ' || to_char(v_month, 'MM.YYYY'));
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object('created', v_created, 'skipped_no_price', v_no_price, 'skipped_paused', v_paused);
end;
$$;

-- Tek bir alacağı diğer hesap türüne çevirir. Yalnızca ortak yapabilir.
-- Koşul: alacağa tahsilat sayılmamış ve fatura bağlanmamış olmalı.
-- Faturasıza çevrilince KDV kalkar (KDV'siz tutar aynı kalır); faturalıya çevrilince
-- müşterinin özel oranı, yoksa hizmetin katalog oranı, o da yoksa %20 uygulanır.
create function public.convert_receivable_kind(p_receivable_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receivable public.receivables;
  v_kind text;
  v_rate numeric;
begin
  if not (private.has_permission('receivables.convert_type') and private.has_permission('finance.uninvoiced')) then
    raise exception 'Alacağın hesap türünü çevirmek için izniniz yok' using errcode = '42501';
  end if;
  select * into v_receivable from public.receivables where id = p_receivable_id for update;
  if not found then
    raise exception 'Alacak bulunamadı' using errcode = 'P0002';
  end if;
  if v_receivable.cancelled_at is not null then
    raise exception 'İptal edilmiş alacak çevrilemez' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payment_allocations where receivable_id = p_receivable_id) then
    raise exception 'Tahsilat sayılmış alacağın hesap türü çevrilemez' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.invoice_receivables where receivable_id = p_receivable_id) then
    raise exception 'Faturaya bağlı alacağın hesap türü çevrilemez' using errcode = 'P0001';
  end if;

  if v_receivable.account_kind = 'invoiced' then
    v_kind := 'uninvoiced';
    v_rate := 0;
  else
    v_kind := 'invoiced';
    select coalesce(c.default_vat_rate, sv.default_vat_rate, 20) into v_rate
    from public.clients c
    left join public.client_services cs on cs.id = v_receivable.client_service_id
    left join public.services sv on sv.id = cs.service_id
    where c.id = v_receivable.client_id;
  end if;

  update public.receivables set account_kind = v_kind, vat_rate = v_rate where id = p_receivable_id;
  return jsonb_build_object('account_kind', v_kind, 'vat_rate', v_rate);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. İzin anahtarları
-- ---------------------------------------------------------------------------

insert into public.permissions (key, section, description) values
  ('finance.view', 'Para', 'Faturalı para kayıtlarını görme: kasa, defter, alacak, tahsilat, gider'),
  ('finance.manage', 'Para', 'Alacak, tahsilat, fatura, gider ve gelir girme'),
  ('receivables.convert_type', 'Para', 'Tek bir alacağı diğer hesap türüne çevirme'),
  ('accounts.manage', 'Para', 'Kasa açma, düzenleme ve kasalar arası transfer');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('partner', 'finance.view'), ('partner', 'finance.manage'),
  ('partner', 'receivables.convert_type'), ('partner', 'accounts.manage'),
  ('manager', 'finance.view'),
  ('accounting', 'finance.view'), ('accounting', 'finance.manage')
) as m (role_key, permission_key)
join public.roles r on r.key = m.role_key
join public.permissions p on p.key = m.permission_key;

-- ---------------------------------------------------------------------------
-- 7. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'ledger_entries', 'transfers', 'receivables', 'invoices', 'invoice_receivables',
    'payments', 'payment_allocations', 'collection_activities', 'expense_categories', 'expenses', 'other_incomes'
  ] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
    -- Defterin kendisi bir kayıttır; ayrıca işlem kaydı tutulmaz.
    if t <> 'ledger_entries' then
      execute format(
        'create trigger log_activity after insert or update or delete on public.%I
         for each row execute function private.log_activity(%L)',
        t, case when t = 'expense_categories' then '' else 'finance.view' end);
    end if;
  end loop;
end;
$$;

create trigger set_timestamps before insert or update on public.periods
  for each row execute function private.set_timestamps();

-- Kural 6: defter satırı değiştirilemez ve silinemez.
create trigger reject_change before update or delete on public.ledger_entries
  for each row execute function private.reject_change();
create trigger prepare_ledger_entry before insert on public.ledger_entries
  for each row execute function private.prepare_ledger_entry();

create trigger prepare_transfer before insert on public.transfers
  for each row execute function private.prepare_transfer();
create trigger reject_if_locked before update or delete on public.transfers
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.transfers
  for each row execute function private.post_transfer_ledger();

create trigger prepare_receivable before insert or update on public.receivables
  for each row execute function private.prepare_receivable();

create trigger prepare_invoice_receivable before insert on public.invoice_receivables
  for each row execute function private.prepare_invoice_receivable();
create trigger reject_if_locked before update on public.invoices
  for each row execute function private.reject_if_locked('cancelled_at');
create trigger release_invoice_receivables after update on public.invoices
  for each row execute function private.release_invoice_receivables();

create trigger set_kind_from_account before insert on public.payments
  for each row execute function private.set_kind_from_account();
create trigger reject_if_locked before update or delete on public.payments
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.payments
  for each row execute function private.post_source_ledger('payment', '1', 'payment_date');
create trigger release_payment_allocations after update on public.payments
  for each row execute function private.release_payment_allocations();

create trigger prepare_payment_allocation before insert or update on public.payment_allocations
  for each row execute function private.prepare_payment_allocation();

create trigger prepare_collection_activity before insert on public.collection_activities
  for each row execute function private.prepare_collection_activity();

create trigger set_kind_from_account before insert on public.expenses
  for each row execute function private.set_kind_from_account();
create trigger reject_if_locked before update or delete on public.expenses
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.expenses
  for each row execute function private.post_source_ledger('expense', '-1', 'expense_date');

create trigger set_kind_from_account before insert on public.other_incomes
  for each row execute function private.set_kind_from_account();
create trigger reject_if_locked before update or delete on public.other_incomes
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.other_incomes
  for each row execute function private.post_source_ledger('other_income', '1', 'income_date');

-- ---------------------------------------------------------------------------
-- 8. RLS kuralları
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  v_kind text := '(account_kind = ''invoiced'' or (select private.has_permission(''finance.uninvoiced'')))';
begin
  foreach t in array array[
    'accounts', 'periods', 'ledger_entries', 'transfers', 'receivables', 'invoices', 'invoice_receivables',
    'payments', 'payment_allocations', 'collection_activities', 'expense_categories', 'expenses', 'other_incomes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Hesap türü taşıyan para tabloları: görmek finance.view, yazmak finance.manage ister;
  -- faturasız satır ayrıca finance.uninvoiced ister.
  foreach t in array array[
    'receivables', 'payments', 'payment_allocations', 'collection_activities', 'expenses', 'other_incomes'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
       using ((select private.has_permission(''finance.view'')) and %s)', t || '_select', t, v_kind);
    execute format(
      'create policy %I on public.%I for insert to authenticated
       with check ((select private.has_permission(''finance.manage'')) and %s)', t || '_insert', t, v_kind);
    execute format(
      'create policy %I on public.%I for update to authenticated
       using ((select private.has_permission(''finance.manage'')) and %s)
       with check ((select private.has_permission(''finance.manage'')) and %s)', t || '_update', t, v_kind, v_kind);
  end loop;

  execute format(
    'create policy payment_allocations_delete on public.payment_allocations for delete to authenticated
     using ((select private.has_permission(''finance.manage'')) and %s)', v_kind);

  -- Kasa: açmak ve düzenlemek accounts.manage ister.
  execute format(
    'create policy accounts_select on public.accounts for select to authenticated
     using ((select private.has_permission(''finance.view'')) and %s)', v_kind);
  execute format(
    'create policy accounts_insert on public.accounts for insert to authenticated
     with check ((select private.has_permission(''accounts.manage'')) and %s)', v_kind);
  execute format(
    'create policy accounts_update on public.accounts for update to authenticated
     using ((select private.has_permission(''accounts.manage'')) and %s)
     with check ((select private.has_permission(''accounts.manage'')) and %s)', v_kind, v_kind);

  -- Defter: yalnızca okunur.
  execute format(
    'create policy ledger_entries_select on public.ledger_entries for select to authenticated
     using ((select private.has_permission(''finance.view'')) and %s)', v_kind);
end;
$$;

create policy periods_select on public.periods for select to authenticated
  using ((select private.has_permission('finance.view')));

-- Transfer: accounts.manage ister; kasalardan biri faturasızsa finance.uninvoiced da ister.
create policy transfers_select on public.transfers for select to authenticated
  using ((select private.has_permission('finance.view'))
         and (not involves_uninvoiced or (select private.has_permission('finance.uninvoiced'))));
create policy transfers_insert on public.transfers for insert to authenticated
  with check ((select private.has_permission('accounts.manage'))
         and (not involves_uninvoiced or (select private.has_permission('finance.uninvoiced'))));
create policy transfers_update on public.transfers for update to authenticated
  using ((select private.has_permission('accounts.manage'))
         and (not involves_uninvoiced or (select private.has_permission('finance.uninvoiced'))))
  with check ((select private.has_permission('accounts.manage'))
         and (not involves_uninvoiced or (select private.has_permission('finance.uninvoiced'))));

-- Fatura yalnızca faturalı alacak içindir.
create policy invoices_select on public.invoices for select to authenticated
  using ((select private.has_permission('finance.view')));
create policy invoices_insert on public.invoices for insert to authenticated
  with check ((select private.has_permission('finance.manage')));
create policy invoices_update on public.invoices for update to authenticated
  using ((select private.has_permission('finance.manage')))
  with check ((select private.has_permission('finance.manage')));

create policy invoice_receivables_select on public.invoice_receivables for select to authenticated
  using ((select private.has_permission('finance.view')));
create policy invoice_receivables_insert on public.invoice_receivables for insert to authenticated
  with check ((select private.has_permission('finance.manage')));
create policy invoice_receivables_delete on public.invoice_receivables for delete to authenticated
  using ((select private.has_permission('finance.manage')));

-- Gider kategorileri: para kayıtlarını gören okur, ayarları yöneten düzenler.
create policy expense_categories_select on public.expense_categories for select to authenticated
  using ((select private.has_permission('finance.view')));
create policy expense_categories_insert on public.expense_categories for insert to authenticated
  with check ((select private.has_permission('settings.manage')));
create policy expense_categories_update on public.expense_categories for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

-- ---------------------------------------------------------------------------
-- 9. İzinler
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon;
revoke all on function public.generate_receivables(date), public.convert_receivable_kind(uuid) from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function public.generate_receivables(date) to authenticated;
grant execute on function public.convert_receivable_kind(uuid) to authenticated;

do $$
declare
  r record;
begin
  -- Tablo, eklenebilen sütunlar, değiştirilebilen sütunlar, silinebilir mi.
  -- Para tutarı, tarih ve kasa sonradan değiştirilemez; hata iptal edilip yeniden girilerek düzeltilir.
  for r in
    select * from (values
      ('accounts', 'name, kind, account_kind, notes', 'name, kind, is_active, notes, archived_at', false),
      ('periods', null, null, false),
      ('ledger_entries', null, null, false),
      ('transfers', 'from_account_id, to_account_id, transfer_date, amount, description', 'description, voided_at, void_reason', false),
      ('receivables', 'client_id, client_service_id, period_month, period_start, period_end, due_date, account_kind, net_amount, vat_rate, description',
                      'due_date, net_amount, vat_rate, description, cancelled_at, cancel_reason', false),
      ('invoices', 'client_id, number, issue_date, notes', 'number, issue_date, notes, cancelled_at', false),
      ('invoice_receivables', 'invoice_id, receivable_id', null, true),
      ('payments', 'client_id, account_id, payment_date, amount, notes', 'notes, voided_at, void_reason', false),
      ('payment_allocations', 'payment_id, receivable_id, amount', null, true),
      ('collection_activities', 'client_id, receivable_id, kind, body, promised_date, occurred_at', 'kind, body, promised_date, occurred_at, archived_at', false),
      ('expense_categories', 'name, sort_order', 'name, sort_order, archived_at', false),
      ('expenses', 'category_id, account_id, expense_date, amount, vat_amount, description', 'category_id, description, voided_at, void_reason', false),
      ('other_incomes', 'account_id, income_date, amount, description', 'description, voided_at, void_reason', false)
    ) as g (tbl, ins, upd, del)
  loop
    execute format('revoke all on public.%I from authenticated', r.tbl);
    execute format('grant select on public.%I to authenticated', r.tbl);
    if r.ins is not null then
      execute format('grant insert (%s) on public.%I to authenticated', r.ins, r.tbl);
    end if;
    if r.upd is not null then
      execute format('grant update (%s) on public.%I to authenticated', r.upd, r.tbl);
    end if;
    if r.del then
      execute format('grant delete on public.%I to authenticated', r.tbl);
    end if;
  end loop;
end;
$$;

revoke all on public.account_balances, public.receivable_balances, public.payment_balances, public.invoice_totals from authenticated;
grant select on public.account_balances, public.receivable_balances, public.payment_balances, public.invoice_totals to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Başlangıç verisi
-- ---------------------------------------------------------------------------

insert into public.expense_categories (name, sort_order) values
  ('Kira ve ofis', 10),
  ('Yazılım ve abonelik', 20),
  ('Reklam bütçesi', 30),
  ('Vergi ve SGK', 40),
  ('KDV ödemesi', 50),
  ('Muhasebe ve hukuk', 60),
  ('Diğer', 90);
