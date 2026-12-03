-- Aşama 3 (para temeli) kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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

-- Kullanıcılar: b1 ortak, b2 yönetici, b3 satış, b4 muhasebe
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'yonetici@test.local', '{"full_name": "Yönetici"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'satis@test.local', '{"full_name": "Satış"}'),
  ('00000000-0000-0000-0000-0000000000b4', 'muhasebe@test.local', '{"full_name": "Muhasebe"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b2', 'manager'),
  ('00000000-0000-0000-0000-0000000000b3', 'sales'),
  ('00000000-0000-0000-0000-0000000000b4', 'accounting')
) as u (id, role_key) join public.roles r on r.key = u.role_key;

update public.app_settings set value = 'false' where key = 'prices_include_vat';

-- Deneme verisi (sunucu olarak). Ay: 2026-03.
insert into public.services (id, name, default_vat_rate) values
  ('00000000-0000-0000-0000-00000000c001', 'SEO', 20),
  ('00000000-0000-0000-0000-00000000c002', 'Hosting', 20);
insert into public.clients (id, name, default_vat_rate) values
  ('00000000-0000-0000-0000-00000000d001', 'Acme', null),
  ('00000000-0000-0000-0000-00000000d002', 'Beta', 10),
  ('00000000-0000-0000-0000-00000000d003', 'Gama', null);
insert into public.client_services (id, client_id, service_id, start_date, billing_period, period_months) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-15', 'monthly', null),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly', null),
  ('00000000-0000-0000-0000-00000000e003', '00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly', null),
  ('00000000-0000-0000-0000-00000000e004', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c002', '2025-03-10', 'yearly', null),
  ('00000000-0000-0000-0000-00000000e005', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c002', '2025-05-01', 'yearly', null),
  ('00000000-0000-0000-0000-00000000e006', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly', null),
  ('00000000-0000-0000-0000-00000000e007', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'monthly', null),
  ('00000000-0000-0000-0000-00000000e008', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-01-01', 'custom', 3),
  ('00000000-0000-0000-0000-00000000e009', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-03-05', 'one_time', null);
-- e001 faturalı 1000 (%20), e002 faturalı 1000 (müşteri oranı %10), e003 faturasız 700,
-- e004 yıllık (Mart yıl dönümü), e005 yıllık (Mayıs; Mart'ta üretilmez),
-- e006 fiyatsız, e007 bütün ay durdurulmuş, e008 üç ayda bir (Ocak, Nisan; Mart'ta üretilmez), e009 tek seferlik.
insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind) values
  ('00000000-0000-0000-0000-00000000e001', '2026-01-15', 1000, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e002', '2026-01-01', 1000, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e003', '2026-01-01', 700, 'uninvoiced'),
  ('00000000-0000-0000-0000-00000000e004', '2025-03-10', 2400, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e005', '2025-05-01', 2400, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e007', '2026-01-01', 500, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e008', '2026-01-01', 900, 'invoiced'),
  ('00000000-0000-0000-0000-00000000e009', '2026-03-05', 5000, 'invoiced');
insert into public.client_service_pauses (client_service_id, paused_from, resumed_on) values
  ('00000000-0000-0000-0000-00000000e007', '2026-02-20', '2026-04-10');

-- Kimliği bilinen faturasız kasa: muhasebe kimliği bilse de kayıt girememeli.
insert into public.accounts (id, name, kind, account_kind) values
  ('00000000-0000-0000-0000-00000000f001', 'Gizli kasa', 'cash', 'uninvoiced');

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
select t.satir('authenticated yalnızca beklenen fonksiyonları çağırabilir', 17, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'execute')$$);
select t.satir('deftere ve aylara istemci yazamaz', 0, $$
  select 1 from information_schema.column_privileges
  where table_schema = 'public' and grantee = 'authenticated' and table_name in ('ledger_entries', 'periods')
    and privilege_type in ('INSERT', 'UPDATE')$$);

-- ---------------------------------------------------------------------------
-- Ortak: kasalar
-- ---------------------------------------------------------------------------
select t.giris('b1');
set local role authenticated;

select t.satir('ortak faturalı ve faturasız kasa açar', 3, $$
  insert into public.accounts (name, kind, account_kind) values
    ('Banka', 'bank', 'invoiced'), ('Kasa', 'cash', 'invoiced'), ('Elden', 'cash', 'uninvoiced')$$);
select t.reddedilmeli('aynı adla ikinci kasa açılamaz', $$
  insert into public.accounts (name, kind, account_kind) values ('banka', 'bank', 'invoiced')$$);
select t.reddedilmeli('kasanın hesap türü sonradan değiştirilemez', $$
  update public.accounts set account_kind = 'uninvoiced' where name = 'Banka'$$);

-- Alacak üretimi
select t.esit('Mart alacakları üretilir', 5, $$select (public.generate_receivables('2026-03-17') ->> 'created')::numeric$$);
select t.esit('ikinci çalıştırma yeni alacak üretmez', 0, $$select (public.generate_receivables('2026-03-01') ->> 'created')::numeric$$);
select t.esit('fiyatsız hizmet bildirilir', 1, $$select (public.generate_receivables('2026-03-01') ->> 'skipped_no_price')::numeric$$);
select t.esit('durdurulmuş hizmet bildirilir', 1, $$select (public.generate_receivables('2026-03-01') ->> 'skipped_paused')::numeric$$);
select t.esit('KDV hariç fiyat: toplam KDV dahil hesaplanır', 1200, $$
  select gross_amount from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e001'$$);
select t.esit('müşteriye özel KDV oranı alacağa taşınır', 1100, $$
  select gross_amount from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e002'$$);
select t.esit('faturasız alacakta KDV yoktur', 700, $$
  select gross_amount from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e003'$$);
select t.satir('yıllık hizmet yıl dönümü ayında üretilir', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e004' and period_end = '2027-02-28'$$);
select t.satir('yıl dönümü olmayan ayda, dönem dışı ayda, fiyatsız ve durdurulmuş hizmette alacak yok', 0, $$
  select 1 from public.receivables where client_service_id in (
    '00000000-0000-0000-0000-00000000e005', '00000000-0000-0000-0000-00000000e006',
    '00000000-0000-0000-0000-00000000e007', '00000000-0000-0000-0000-00000000e008')$$);
select t.satir('tek seferlik hizmet başladığı ay üretilir', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e009' and gross_amount = 6000$$);
select t.esit('tek seferlik hizmet sonraki ay üretilmez; üç aylık hizmet Nisan''da üretilir', 5, $$
  select (public.generate_receivables('2026-04-01') ->> 'created')::numeric$$);
select t.satir('Nisan: tek seferlik yok, üç aylık var', 1, $$
  select 1 from public.receivables where period_month = '2026-04-01'
    and client_service_id in ('00000000-0000-0000-0000-00000000e008', '00000000-0000-0000-0000-00000000e009')$$);
reset role;
select t.reddedilmeli('aynı hizmete aynı ay ikinci dönem alacağı eklenemez (sunucu dahil)', $$
  insert into public.receivables (client_id, client_service_id, source, period_month, due_date, account_kind, net_amount, vat_rate)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', 'service_period', '2026-03-01', '2026-03-01', 'invoiced', 1, 20)$$);
select t.giris('b1');
set local role authenticated;

select t.satir('elle alacak girilir', 1, $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount, vat_rate, description)
  values ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-20', 'invoiced', 500, 20, 'Ek iş')$$);
select t.reddedilmeli('istemci dönem alacağı kaynağını yazamaz', $$
  insert into public.receivables (client_id, source, period_month, due_date, account_kind, net_amount)
  values ('00000000-0000-0000-0000-00000000d001', 'service_period', '2026-03-01', '2026-03-20', 'invoiced', 500)$$);
select t.reddedilmeli('başka müşterinin hizmetine alacak yazılamaz', $$
  insert into public.receivables (client_id, client_service_id, period_month, due_date, account_kind, net_amount)
  values ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000e001', '2026-03-01', '2026-03-20', 'invoiced', 500)$$);

-- Tahsilat ve defter
select t.satir('tahsilat girilir', 1, $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  select '00000000-0000-0000-0000-00000000d001', id, '2026-03-10', 1500 from public.accounts where name = 'Banka'$$);
select t.esit('tahsilat deftere giriş olarak düşer', 1500, $$
  select balance from public.account_balances b join public.accounts a on a.id = b.account_id where a.name = 'Banka'$$);
select t.reddedilmeli('istemci deftere satır yazamaz', $$
  insert into public.ledger_entries (account_id, entry_date, amount, entry_type, source_table, source_id, account_kind)
  select id, '2026-03-10', 5, 'adjustment', 'x', gen_random_uuid(), 'invoiced' from public.accounts where name = 'Banka'$$);
select t.reddedilmeli('tahsilat tutarı sonradan değiştirilemez', $$
  update public.payments set amount = 1 where amount = 1500$$);

select t.satir('tahsilat alacağa sayılır', 1, $$
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 1000 from public.payments p, public.receivables r
  where p.amount = 1500 and r.client_service_id = '00000000-0000-0000-0000-00000000e001' and r.period_month = '2026-03-01'$$);
select t.satir('kısmi tahsilat: durum kısmi ya da gecikmiş', 1, $$
  select 1 from public.receivable_balances b join public.receivables r on r.id = b.receivable_id
  where r.client_service_id = '00000000-0000-0000-0000-00000000e001' and r.period_month = '2026-03-01'
    and b.remaining_amount = 200 and b.status in ('partial', 'overdue')$$);
select t.reddedilmeli('alacağın kalanından fazlası sayılamaz', $$
  with p as (
    insert into public.payments (client_id, account_id, payment_date, amount)
    select '00000000-0000-0000-0000-00000000d001', id, '2026-03-10', 300 from public.accounts where name = 'Banka'
    returning id)
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 300 from p, public.receivables r
  where r.client_service_id = '00000000-0000-0000-0000-00000000e001' and r.period_month = '2026-03-01'$$);
select t.reddedilmeli('eşleşme tutarı sonradan değiştirilemez', $$update public.payment_allocations set amount = 1$$);
select t.reddedilmeli('tahsilat tutarından fazlası dağıtılamaz', $$
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 600 from public.payments p, public.receivables r
  where p.amount = 1500 and r.description = 'Ek iş'$$);
select t.satir('kalan tutar ikinci alacağa sayılır', 1, $$
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 500 from public.payments p, public.receivables r
  where p.amount = 1500 and r.description = 'Ek iş'$$);
select t.esit('tahsilatın dağıtılmamış kısmı sıfır', 0, $$
  select unallocated_amount from public.payment_balances b join public.payments p on p.id = b.payment_id where p.amount = 1500$$);
select t.reddedilmeli('başka müşterinin alacağına sayılamaz', $$
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 1 from public.payments p, public.receivables r
  where p.amount = 1500 and r.client_service_id = '00000000-0000-0000-0000-00000000e002' and r.period_month = '2026-03-01'$$);
select t.reddedilmeli('tahsilat sayılmış alacak iptal edilemez', $$
  update public.receivables set cancelled_at = now() where description = 'Ek iş'$$);
select t.reddedilmeli('alacak tutarı tahsil edilenin altına inemez', $$
  update public.receivables set net_amount = 100 where description = 'Ek iş'$$);

-- Hesap türü ayrımı
select t.satir('faturasız kasaya tahsilat girilir', 1, $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  select '00000000-0000-0000-0000-00000000d003', id, '2026-03-11', 700 from public.accounts where name = 'Elden'$$);
select t.satir('tahsilat hesap türünü kasadan alır', 1, $$
  select 1 from public.payments where amount = 700 and account_kind = 'uninvoiced'$$);
select t.reddedilmeli('faturalı kasadaki tahsilat faturasız alacağa sayılamaz', $$
  with p as (
    insert into public.payments (client_id, account_id, payment_date, amount)
    select '00000000-0000-0000-0000-00000000d003', id, '2026-03-11', 50 from public.accounts where name = 'Banka'
    returning id)
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 50 from p, public.receivables r
  where r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01'$$);
select t.satir('faturasız tahsilat faturasız alacağa sayılır ve alacak ödenmiş olur', 1, $$
  with a as (
    insert into public.payment_allocations (payment_id, receivable_id, amount)
    select p.id, r.id, 700 from public.payments p, public.receivables r
    where p.amount = 700 and r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01'
    returning receivable_id)
  select 1 from a$$);
select t.satir('ödenen alacağın durumu ödendi', 1, $$
  select 1 from public.receivable_balances b join public.receivables r on r.id = b.receivable_id
  where r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01' and b.status = 'paid'$$);

-- Gider, gelir, transfer
select t.satir('gider girilir', 1, $$
  insert into public.expenses (account_id, expense_date, amount, vat_amount, description, category_id)
  select a.id, '2026-03-12', 300, 50, 'Ofis kirası', c.id from public.accounts a, public.expense_categories c
  where a.name = 'Banka' and c.name = 'Kira ve ofis'$$);
select t.satir('hizmet dışı gelir girilir', 1, $$
  insert into public.other_incomes (account_id, income_date, amount, description)
  select id, '2026-03-12', 100, 'Faiz' from public.accounts where name = 'Banka'$$);
select t.esit('banka bakiyesi: 1500 - 300 + 100', 1300, $$
  select balance from public.account_balances b join public.accounts a on a.id = b.account_id where a.name = 'Banka'$$);
select t.satir('transfer yapılır', 1, $$
  insert into public.transfers (from_account_id, to_account_id, transfer_date, amount, description)
  select f.id, k.id, '2026-03-13', 400, 'Kasaya' from public.accounts f, public.accounts k where f.name = 'Banka' and k.name = 'Kasa'$$);
select t.satir('transfer deftere iki satır düşer', 2, $$
  select 1 from public.ledger_entries where entry_type = 'transfer'$$);
select t.esit('transfer sonrası banka 900', 900, $$
  select balance from public.account_balances b join public.accounts a on a.id = b.account_id where a.name = 'Banka'$$);
select t.esit('transfer sonrası kasa 400', 400, $$
  select balance from public.account_balances b join public.accounts a on a.id = b.account_id where a.name = 'Kasa'$$);
select t.reddedilmeli('kasa kendine transfer yapamaz', $$
  insert into public.transfers (from_account_id, to_account_id, transfer_date, amount)
  select id, id, '2026-03-13', 1 from public.accounts where name = 'Banka'$$);
select t.satir('ortak türler arası transfer yapabilir', 1, $$
  insert into public.transfers (from_account_id, to_account_id, transfer_date, amount)
  select f.id, k.id, '2026-03-13', 100 from public.accounts f, public.accounts k where f.name = 'Elden' and k.name = 'Kasa'$$);

-- İptal: ters satır
select t.satir('gider iptal edilir', 1, $$
  update public.expenses set voided_at = now(), void_reason = 'Yanlış kasa' where description = 'Ofis kirası'$$);
select t.satir('iptal deftere ters satır düşer', 1, $$
  select 1 from public.ledger_entries where entry_type = 'expense' and reverses_id is not null and amount = 300$$);
select t.esit('gider iptali sonrası banka 1200', 1200, $$
  select balance from public.account_balances b join public.accounts a on a.id = b.account_id where a.name = 'Banka'$$);
select t.reddedilmeli('iptal edilmiş gider yeniden değiştirilemez', $$
  update public.expenses set description = 'x' where description = 'Ofis kirası'$$);
select t.satir('tahsilat iptal edilir', 1, $$
  update public.payments set voided_at = now(), void_reason = 'Çek karşılıksız' where amount = 700$$);
select t.satir('iptal edilen tahsilatın eşleşmesi kalkar, alacak yeniden açık', 1, $$
  select 1 from public.receivable_balances b join public.receivables r on r.id = b.receivable_id
  where r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01' and b.allocated_amount = 0$$);
select t.reddedilmeli('iptal edilmiş tahsilat alacağa sayılamaz', $$
  insert into public.payment_allocations (payment_id, receivable_id, amount)
  select p.id, r.id, 1 from public.payments p, public.receivables r
  where p.amount = 700 and r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01'$$);

-- Fatura
select t.satir('fatura girilir ve alacağa bağlanır', 1, $$
  with i as (
    insert into public.invoices (client_id, number, issue_date)
    values ('00000000-0000-0000-0000-00000000d002', 'WLU2026000001', '2026-03-05') returning id)
  insert into public.invoice_receivables (invoice_id, receivable_id)
  select i.id, r.id from i, public.receivables r
  where r.client_service_id = '00000000-0000-0000-0000-00000000e002' and r.period_month = '2026-03-01'$$);
select t.esit('fatura tutarı alacaktan gelir', 1100, $$
  select gross_amount from public.invoice_totals t join public.invoices i on i.id = t.invoice_id where i.number = 'WLU2026000001'$$);
select t.reddedilmeli('bir alacak ikinci faturaya bağlanamaz', $$
  with i as (
    insert into public.invoices (client_id, number, issue_date)
    values ('00000000-0000-0000-0000-00000000d002', 'WLU2026000002', '2026-03-05') returning id)
  insert into public.invoice_receivables (invoice_id, receivable_id)
  select i.id, r.id from i, public.receivables r
  where r.client_service_id = '00000000-0000-0000-0000-00000000e002' and r.period_month = '2026-03-01'$$);
select t.reddedilmeli('faturasız alacağa fatura kesilemez', $$
  insert into public.invoice_receivables (invoice_id, receivable_id)
  select i.id, r.id from public.invoices i, public.receivables r
  where i.number = 'WLU2026000001' and r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01'$$);
select t.reddedilmeli('faturaya bağlı alacağın tutarı değiştirilemez', $$
  update public.receivables set net_amount = 1 where client_service_id = '00000000-0000-0000-0000-00000000e002' and period_month = '2026-03-01'$$);
select t.reddedilmeli('faturaya bağlı alacak iptal edilemez', $$
  update public.receivables set cancelled_at = now() where client_service_id = '00000000-0000-0000-0000-00000000e002' and period_month = '2026-03-01'$$);

-- Hesap türü çevirme
select t.reddedilmeli('faturaya bağlı alacak çevrilemez', $$
  select public.convert_receivable_kind((select id from public.receivables
    where client_service_id = '00000000-0000-0000-0000-00000000e002' and period_month = '2026-03-01'))$$);
select t.satir('ortak faturalı alacağı faturasıza çevirir', 1, $$
  select public.convert_receivable_kind((select id from public.receivables
    where client_service_id = '00000000-0000-0000-0000-00000000e004'))$$);
select t.satir('çevrilen alacak faturasız', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e004' and account_kind = 'uninvoiced' and gross_amount = 2400$$);
select t.satir('geri çevrilince KDV yeniden uygulanır', 1, $$
  select public.convert_receivable_kind((select id from public.receivables
    where client_service_id = '00000000-0000-0000-0000-00000000e004'))$$);
select t.satir('geri çevrilen alacak faturalı ve KDV dahil 2880', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000e004' and account_kind = 'invoiced' and gross_amount = 2880$$);

-- Tahsilat takibi
select t.satir('tahsilat takibi notu girilir', 1, $$
  insert into public.collection_activities (client_id, receivable_id, kind, body, promised_date)
  select r.client_id, r.id, 'promise', 'Cuma ödeyecek', '2026-03-20' from public.receivables r
  where r.client_service_id = '00000000-0000-0000-0000-00000000e003' and r.period_month = '2026-03-01'$$);
reset role;

-- Kapalı ay (kapatma işlemi Aşama 4'te; burada kilit sınanır)
insert into public.periods (month, closed_at) values ('2026-02-01', now());
select t.giris('b1');
set local role authenticated;
select t.reddedilmeli('kapalı aya tahsilat girilemez', $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  select '00000000-0000-0000-0000-00000000d001', id, '2026-02-15', 10 from public.accounts where name = 'Banka'$$);
select t.reddedilmeli('kapalı aya gider girilemez', $$
  insert into public.expenses (account_id, expense_date, amount, description)
  select id, '2026-02-28', 10, 'x' from public.accounts where name = 'Banka'$$);
select t.reddedilmeli('kapalı aya transfer girilemez', $$
  insert into public.transfers (from_account_id, to_account_id, transfer_date, amount)
  select f.id, k.id, '2026-02-01', 1 from public.accounts f, public.accounts k where f.name = 'Banka' and k.name = 'Kasa'$$);
select t.reddedilmeli('kapalı ay için alacak üretilemez', $$select public.generate_receivables('2026-02-01')$$);
select t.reddedilmeli('istemci ay kapatamaz', $$insert into public.periods (month, closed_at) values ('2026-03-01', now())$$);
reset role;

-- Kapalı aydaki kaydın iptali: ters satır bugüne yazılır
insert into public.periods (month, closed_at) values ('2026-03-01', now());
select t.giris('b1');
set local role authenticated;
select t.satir('kapalı aydaki gelir iptal edilebilir', 1, $$
  update public.other_incomes set voided_at = now(), void_reason = 'Yanlış' where description = 'Faiz'$$);
select t.satir('ters satır kapalı aya değil bugüne yazılır', 1, $$
  select 1 from public.ledger_entries where entry_type = 'other_income' and reverses_id is not null
    and entry_date = (now() at time zone 'Europe/Istanbul')::date$$);
reset role;
delete from public.periods where month = '2026-03-01';

-- Defter değişmez (sunucu dahil)
select t.reddedilmeli('defter satırı değiştirilemez', $$update public.ledger_entries set amount = 1$$);
select t.reddedilmeli('defter satırı silinemez', $$delete from public.ledger_entries$$);

-- ---------------------------------------------------------------------------
-- Muhasebe: faturalıyı görür ve girer, faturasızı göremez
-- ---------------------------------------------------------------------------
select t.giris('b4');
set local role authenticated;
select t.satir('muhasebe yalnızca faturalı kasaları görür', 2, $$select 1 from public.accounts$$);
select t.satir('muhasebe faturasız alacağı göremez', 0, $$select 1 from public.receivables where account_kind = 'uninvoiced'$$);
select t.satir('muhasebe faturasız tahsilatı göremez', 0, $$select 1 from public.payments where account_kind = 'uninvoiced'$$);
select t.satir('muhasebe faturasız defter satırını göremez', 0, $$select 1 from public.ledger_entries where account_kind = 'uninvoiced'$$);
select t.satir('muhasebe faturasız kasayı içeren transferi göremez', 1, $$select 1 from public.transfers$$);
select t.satir('muhasebe faturasız tahsilat takibini göremez', 0, $$select 1 from public.collection_activities$$);
select t.satir('muhasebe faturasız kayıtların işlem kaydını göremez', 0, $$
  select 1 from public.activity_logs where new_data ->> 'account_kind' = 'uninvoiced' or old_data ->> 'account_kind' = 'uninvoiced'$$);
select t.satir('muhasebe faturalı tahsilat girer', 1, $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  select '00000000-0000-0000-0000-00000000d002', id, '2026-03-15', 1100 from public.accounts where name = 'Banka'$$);
select t.reddedilmeli('muhasebe faturasız kasaya tahsilat giremez', $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  values ('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-00000000f001', '2026-03-15', 5)$$);
select t.reddedilmeli('muhasebe faturasız kasaya gider giremez', $$
  insert into public.expenses (account_id, expense_date, amount, description)
  values ('00000000-0000-0000-0000-00000000f001', '2026-03-15', 5, 'x')$$);
select t.reddedilmeli('muhasebe faturasız alacak giremez', $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount)
  values ('00000000-0000-0000-0000-00000000d003', '2026-03-01', '2026-03-20', 'uninvoiced', 5)$$);
select t.reddedilmeli('muhasebe kasa açamaz', $$
  insert into public.accounts (name, kind, account_kind) values ('Yeni', 'bank', 'invoiced')$$);
select t.reddedilmeli('muhasebe transfer yapamaz', $$
  insert into public.transfers (from_account_id, to_account_id, transfer_date, amount)
  select f.id, k.id, '2026-03-13', 1 from public.accounts f, public.accounts k where f.name = 'Banka' and k.name = 'Kasa'$$);
select t.reddedilmeli('muhasebe alacağın hesap türünü çeviremez', $$
  select public.convert_receivable_kind((select id from public.receivables where description = 'Ek iş'))$$);
select t.esit('muhasebe alacak üretebilir', 0, $$select (public.generate_receivables('2026-03-01') ->> 'created')::numeric$$);
reset role;

-- Yönetici: görür, giremez. Satış: hiç göremez.
select t.giris('b2');
set local role authenticated;
select t.satir('yönetici faturalı alacakları görür', 1, $$select 1 from public.receivables where description = 'Ek iş'$$);
select t.reddedilmeli('yönetici tahsilat giremez', $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  select '00000000-0000-0000-0000-00000000d002', id, '2026-03-15', 1 from public.accounts where name = 'Banka'$$);
select t.reddedilmeli('yönetici alacak üretemez', $$select public.generate_receivables('2026-03-01')$$);
reset role;

select t.giris('b3');
set local role authenticated;
select t.satir('satış kasaları göremez', 0, $$select 1 from public.accounts$$);
select t.satir('satış alacakları göremez', 0, $$select 1 from public.receivables$$);
select t.satir('satış defteri göremez', 0, $$select 1 from public.ledger_entries$$);
select t.satir('satış bakiyeleri göremez', 0, $$select 1 from public.account_balances$$);
reset role;

select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
