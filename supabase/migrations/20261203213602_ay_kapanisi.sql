-- Aşama 4: ortak payları, ay kapanışı, kâr dağıtımı ve kâr payı ödemesi. Tablolar, kurallar ve izinler.
-- Hesap ve kapanış fonksiyonları bir sonraki dosyadadır.
-- Tasarım: docs/VERI-TASARIMI.md, bölüm 5.5.
--
--   * Kâr tahakkuk esasıyla hesaplanır: ayın alacakları ve hizmet dışı gelirleri gelir;
--     ayın giderleri, maaş borçları ve tedarikçi hakedişleri giderdir. Tutarlar KDV dahildir.
--   * Kapanış deftere satır yazmaz. Kâr payının ortağa ödenmesi ayrı bir kayıttır ve deftere düşer.
--   * Kapalı ayın alacağı, maaş borcu ve hakedişi eklenemez, tutarı değiştirilemez, iptal edilemez.
--   * Yeniden açma kapanış kaydını geçersiz işaretler; ödenmiş kâr payı varken ay açılamaz.

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

-- Ortağın tarihli kâr payı. Aynı `valid_from` tarihli satırlar bir takımdır ve toplamı 100'dür.
-- İstemci doğrudan yazamaz; takım `set_partner_shares` ile tek işlemde değişir.
create table public.partner_shares (
  id uuid primary key default gen_random_uuid(),
  valid_from date not null check (extract(day from valid_from) = 1),
  profile_id uuid not null references public.profiles (id),
  share_percent numeric(5,2) not null check (share_percent > 0 and share_percent <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (valid_from, profile_id)
);

-- Her kapanış çalışması. Yeniden açılınca silinmez, geçersiz işaretlenir.
create table public.period_closes (
  id uuid primary key default gen_random_uuid(),
  period_month date not null check (extract(day from period_month) = 1),
  -- Hesap türü başına: service_income, other_income, expenses, payroll, vendors, profit, collected.
  totals jsonb not null,
  closed_at timestamptz not null default now(),
  closed_by uuid references public.profiles (id),
  is_valid boolean not null default true,
  invalidated_at timestamptz,
  invalidated_by uuid references public.profiles (id),
  invalidate_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index period_closes_valid_key on public.period_closes (period_month) where is_valid;

create table public.profit_distributions (
  id uuid primary key default gen_random_uuid(),
  period_close_id uuid not null references public.period_closes (id),
  period_month date not null,
  profile_id uuid not null references public.profiles (id),
  account_kind text not null check (account_kind in ('invoiced', 'uninvoiced')),
  share_percent numeric(5,2) not null,
  -- Zarar ayında eksi olabilir.
  amount numeric(14,2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (period_close_id, profile_id, account_kind)
);

-- Kâr payının ortağa ödenmesi.
create table public.profit_payouts (
  id uuid primary key default gen_random_uuid(),
  profit_distribution_id uuid not null references public.profit_distributions (id),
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
create index profit_payouts_distribution_idx on public.profit_payouts (profit_distribution_id);

-- ---------------------------------------------------------------------------
-- 2. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- Kapalı ayın dönem kaydı (alacak, maaş borcu, hakediş) eklenemez; tutarı, türü, dönemi
-- değiştirilemez ve iptal edilemez. Vade ve açıklama gibi alanlar değişebilir.
create function private.reject_if_period_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb := to_jsonb(new);
  k text;
  v_changed boolean := tg_op = 'INSERT';
begin
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    foreach k in array array['period_month', 'amount', 'net_amount', 'vat_rate', 'gross_amount', 'account_kind', 'cancelled_at'] loop
      if (v_old -> k) is distinct from (v_new -> k) then
        v_changed := true;
      end if;
    end loop;
  end if;
  if v_changed and (private.is_period_closed(new.period_month)
                    or (tg_op = 'UPDATE' and private.is_period_closed(old.period_month))) then
    raise exception '% ayı kapalı; bu kayıt eklenemez ve değiştirilemez', to_char(new.period_month, 'MM.YYYY')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Kâr payı ödemesi: geçerli kapanışın payına yapılır, payı aşamaz, kasa payın hesap türünde olmalıdır.
create function private.prepare_profit_payout()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dist public.profit_distributions;
  v_account public.accounts;
  v_valid boolean;
  v_paid numeric;
begin
  select * into v_dist from public.profit_distributions where id = new.profit_distribution_id for update;
  select * into v_account from public.accounts where id = new.account_id;
  if v_dist.id is null or v_account.id is null then
    raise exception 'Kâr payı ya da kasa bulunamadı' using errcode = 'P0002';
  end if;
  select c.is_valid into v_valid from public.period_closes c where c.id = v_dist.period_close_id;
  if not v_valid then
    raise exception 'Bu kapanış geçersiz; kâr payı ödenemez' using errcode = 'P0001';
  end if;
  if not v_account.is_active or v_account.archived_at is not null then
    raise exception '% kasası kullanımda değil', v_account.name using errcode = 'P0001';
  end if;
  if v_account.account_kind <> v_dist.account_kind then
    raise exception 'Faturalı kâr payı faturalı kasadan, faturasız kâr payı faturasız kasadan ödenir' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.profit_payouts
  where profit_distribution_id = new.profit_distribution_id and voided_at is null;
  if v_paid + new.amount > v_dist.amount then
    raise exception 'Kâr payının kalanı % TL; daha fazlası ödenemez', greatest(v_dist.amount - v_paid, 0) using errcode = 'P0001';
  end if;
  new.account_kind := v_account.account_kind;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Görünüm
-- ---------------------------------------------------------------------------

create view public.profit_distribution_balances with (security_invoker = true) as
select
  d.id as profit_distribution_id,
  coalesce(p.paid, 0)::numeric(14,2) as paid_amount,
  (d.amount - coalesce(p.paid, 0))::numeric(14,2) as remaining_amount
from public.profit_distributions d
left join (
  select profit_distribution_id, sum(amount) as paid from public.profit_payouts where voided_at is null group by profit_distribution_id
) p on p.profit_distribution_id = d.id;

-- ---------------------------------------------------------------------------
-- 6. İzin anahtarları
-- ---------------------------------------------------------------------------

insert into public.permissions (key, section, description) values
  ('period.close', 'Para', 'Ay kapatma, ortak paylarını belirleme, kâr payı ödeme'),
  ('period.reopen', 'Para', 'Kapalı ayı yeniden açma');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in ('period.close', 'period.reopen')
where r.key = 'partner';

-- ---------------------------------------------------------------------------
-- 7. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['partner_shares', 'period_closes', 'profit_distributions', 'profit_payouts'] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
       for each row execute function private.log_activity(%L)', t, 'period.close');
  end loop;

  foreach t in array array['receivables', 'vendor_accruals', 'payroll_entries'] loop
    execute format(
      'create trigger reject_if_period_closed before insert or update on public.%I
       for each row execute function private.reject_if_period_closed()', t);
  end loop;
end;
$$;

create trigger prepare_profit_payout before insert on public.profit_payouts
  for each row execute function private.prepare_profit_payout();
create trigger reject_if_locked before update or delete on public.profit_payouts
  for each row execute function private.reject_if_locked('voided_at');
create trigger post_ledger after insert or update on public.profit_payouts
  for each row execute function private.post_source_ledger('profit_payout', '-1', 'payment_date');

-- ---------------------------------------------------------------------------
-- 8. RLS kuralları
-- ---------------------------------------------------------------------------

alter table public.partner_shares enable row level security;
alter table public.period_closes enable row level security;
alter table public.profit_distributions enable row level security;
alter table public.profit_payouts enable row level security;

create policy partner_shares_select on public.partner_shares for select to authenticated
  using ((select private.has_permission('period.close')));
create policy period_closes_select on public.period_closes for select to authenticated
  using ((select private.has_permission('period.close')) and (select private.has_permission('finance.uninvoiced')));
create policy profit_distributions_select on public.profit_distributions for select to authenticated
  using ((select private.has_permission('period.close'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));

create policy profit_payouts_select on public.profit_payouts for select to authenticated
  using ((select private.has_permission('period.close'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));
create policy profit_payouts_insert on public.profit_payouts for insert to authenticated
  with check ((select private.has_permission('period.close'))
              and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));
create policy profit_payouts_update on public.profit_payouts for update to authenticated
  using ((select private.has_permission('period.close'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))))
  with check ((select private.has_permission('period.close'))
              and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced'))));

-- Kâr payı ödemesinin defter satırını yalnızca period.close izni olan görür.
alter policy ledger_entries_select on public.ledger_entries
  using ((select private.has_permission('finance.view'))
         and (account_kind = 'invoiced' or (select private.has_permission('finance.uninvoiced')))
         and (entry_type <> 'payroll_payment' or (select private.has_permission('payroll.view')))
         and (entry_type <> 'profit_payout' or (select private.has_permission('period.close'))));

-- ---------------------------------------------------------------------------
-- 9. İzinler
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function private.account_balance(uuid) to authenticated;

revoke all on public.partner_shares, public.period_closes, public.profit_distributions, public.profit_payouts,
  public.profit_distribution_balances from authenticated;
grant select on public.partner_shares, public.period_closes, public.profit_distributions, public.profit_payouts,
  public.profit_distribution_balances to authenticated;
grant insert (profit_distribution_id, account_id, payment_date, amount, notes) on public.profit_payouts to authenticated;
grant update (notes, voided_at, void_reason) on public.profit_payouts to authenticated;
