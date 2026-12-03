-- Tedarikçi, maaş ve tekrarlayan gider kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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

-- Deneme verisi (sunucu olarak)
insert into public.accounts (id, name, kind, account_kind) values
  ('00000000-0000-0000-0000-00000000f001', 'Banka', 'bank', 'invoiced'),
  ('00000000-0000-0000-0000-00000000f002', 'Elden', 'cash', 'uninvoiced');
insert into public.other_incomes (account_id, income_date, amount, description) values
  ('00000000-0000-0000-0000-00000000f001', '2026-03-01', 100000, 'Açılış'),
  ('00000000-0000-0000-0000-00000000f002', '2026-03-01', 50000, 'Açılış');

select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('görünümler okuyanın yetkisiyle çalışır', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and not coalesce(c.reloptions::text[] @> array['security_invoker=true'], false)$$);

-- ---------------------------------------------------------------------------
-- Ortak
-- ---------------------------------------------------------------------------
select t.giris('b1');
set local role authenticated;

-- Tedarikçi
select t.satir('tedarikçi eklenir', 1, $$insert into public.vendors (name) values ('Ajans X')$$);
select t.satir('tedarikçi ataması eklenir', 2, $$
  insert into public.vendor_assignments (vendor_id, start_date, end_date, amount, account_kind, description)
  select id, date '2026-01-01', null::date, 3000, 'invoiced', 'İçerik' from public.vendors where name = 'Ajans X'
  union all
  select id, date '2026-01-01', date '2026-02-28', 500, 'invoiced', 'Biten iş' from public.vendors where name = 'Ajans X'$$);
select t.esit('Mart hakedişi üretilir (biten atama hariç)', 1, $$select (public.generate_vendor_accruals('2026-03-10') ->> 'created')::numeric$$);
select t.esit('ikinci çalıştırma yeni hakediş üretmez', 0, $$select (public.generate_vendor_accruals('2026-03-01') ->> 'created')::numeric$$);
select t.satir('tedarikçi ödemesi girilir', 1, $$
  insert into public.vendor_payments (vendor_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-03-15', 2000 from public.vendors where name = 'Ajans X'$$);
select t.esit('tedarikçi ödemesi kasadan çıkar', 98000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);
select t.reddedilmeli('ödemeden fazlası hakedişe sayılamaz', $$
  insert into public.vendor_payment_allocations (vendor_payment_id, vendor_accrual_id, amount)
  select p.id, a.id, 2500 from public.vendor_payments p, public.vendor_accruals a$$);
select t.satir('ödeme hakedişe sayılır', 1, $$
  insert into public.vendor_payment_allocations (vendor_payment_id, vendor_accrual_id, amount)
  select p.id, a.id, 2000 from public.vendor_payments p, public.vendor_accruals a$$);
select t.satir('hakediş kısmi ödenmiş görünür', 1, $$
  select 1 from public.vendor_accrual_balances where status = 'partial' and remaining_amount = 1000$$);
select t.reddedilmeli('hakedişin kalanından fazlası sayılamaz', $$
  with p as (
    insert into public.vendor_payments (vendor_id, account_id, payment_date, amount)
    select id, '00000000-0000-0000-0000-00000000f001', '2026-03-16', 1500 from public.vendors where name = 'Ajans X'
    returning id)
  insert into public.vendor_payment_allocations (vendor_payment_id, vendor_accrual_id, amount)
  select p.id, a.id, 1500 from p, public.vendor_accruals a$$);
select t.reddedilmeli('faturasız kasadan faturalı hakediş ödenemez', $$
  with p as (
    insert into public.vendor_payments (vendor_id, account_id, payment_date, amount)
    select id, '00000000-0000-0000-0000-00000000f002', '2026-03-16', 100 from public.vendors where name = 'Ajans X'
    returning id)
  insert into public.vendor_payment_allocations (vendor_payment_id, vendor_accrual_id, amount)
  select p.id, a.id, 100 from p, public.vendor_accruals a$$);
select t.reddedilmeli('ödeme sayılmış hakediş iptal edilemez', $$update public.vendor_accruals set cancelled_at = now()$$);
select t.reddedilmeli('hakediş ödenenin altına inemez', $$update public.vendor_accruals set amount = 1500$$);
select t.satir('tedarikçi ödemesi iptal edilir', 1, $$
  update public.vendor_payments set voided_at = now(), void_reason = 'Yanlış' where amount = 2000$$);
select t.esit('iptal sonrası kasa eski bakiyesine döner', 100000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);
select t.satir('iptal sonrası hakediş yeniden açık', 1, $$
  select 1 from public.vendor_accrual_balances where status = 'pending' and remaining_amount = 3000$$);

-- Maaş
select t.satir('maaş belirlenir (faturalı ve faturasız)', 3, $$
  insert into public.salary_configs (profile_id, valid_from, amount, account_kind) values
    ('00000000-0000-0000-0000-0000000000b2', '2026-01-01', 40000, 'invoiced'),
    ('00000000-0000-0000-0000-0000000000b2', '2026-04-01', 45000, 'invoiced'),
    ('00000000-0000-0000-0000-0000000000b3', '2026-01-01', 10000, 'uninvoiced')$$);
select t.reddedilmeli('aynı kişiye aynı tarihte ikinci maaş satırı girilemez', $$
  insert into public.salary_configs (profile_id, valid_from, amount, account_kind)
  values ('00000000-0000-0000-0000-0000000000b2', '2026-01-01', 1, 'invoiced')$$);
select t.reddedilmeli('maaş tutarı sonradan değiştirilemez', $$update public.salary_configs set amount = 1$$);
select t.esit('Mart maaşları üretilir', 2, $$select (public.generate_payroll('2026-03-05') ->> 'created')::numeric$$);
select t.esit('ikinci çalıştırma yeni maaş üretmez', 0, $$select (public.generate_payroll('2026-03-01') ->> 'created')::numeric$$);
select t.satir('Mart maaşı o gün geçerli tutardan', 1, $$
  select 1 from public.payroll_entries where profile_id = '00000000-0000-0000-0000-0000000000b2' and amount = 40000$$);
select t.esit('Nisan maaşı yeni tutardan üretilir', 2, $$select (public.generate_payroll('2026-04-01') ->> 'created')::numeric$$);
select t.satir('Nisan maaşı zamlı', 1, $$
  select 1 from public.payroll_entries where period_month = '2026-04-01' and amount = 45000$$);
select t.satir('maaş ödenir', 1, $$
  insert into public.payroll_payments (payroll_entry_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-03-31', 30000 from public.payroll_entries
  where period_month = '2026-03-01' and account_kind = 'invoiced'$$);
select t.reddedilmeli('maaşın kalanından fazlası ödenemez', $$
  insert into public.payroll_payments (payroll_entry_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-03-31', 10001 from public.payroll_entries
  where period_month = '2026-03-01' and account_kind = 'invoiced'$$);
select t.reddedilmeli('faturasız maaş faturalı kasadan ödenemez', $$
  insert into public.payroll_payments (payroll_entry_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-03-31', 10 from public.payroll_entries
  where period_month = '2026-03-01' and account_kind = 'uninvoiced'$$);
select t.satir('faturasız maaş faturasız kasadan ödenir', 1, $$
  insert into public.payroll_payments (payroll_entry_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f002', '2026-03-31', 10000 from public.payroll_entries
  where period_month = '2026-03-01' and account_kind = 'uninvoiced'$$);
select t.satir('maaş durumları hesaplanır', 2, $$
  select 1 from public.payroll_entry_balances b join public.payroll_entries e on e.id = b.payroll_entry_id
  where e.period_month = '2026-03-01' and b.status in ('partial', 'paid')$$);
select t.reddedilmeli('ödeme yapılmış maaş iptal edilemez', $$
  update public.payroll_entries set cancelled_at = now() where period_month = '2026-03-01'$$);
select t.esit('maaş ödemesi kasadan çıkar', 70000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);

-- Tekrarlayan gider
select t.satir('tekrarlayan gider şablonu eklenir', 1, $$
  insert into public.recurring_expense_templates (description, account_id, amount, day_of_month)
  values ('Ofis kirası', '00000000-0000-0000-0000-00000000f001', 15000, 5)$$);
select t.satir('şablondan gider girilir', 1, $$
  insert into public.expenses (account_id, expense_date, amount, description, recurring_template_id)
  select account_id, '2026-03-05', amount, description, id from public.recurring_expense_templates$$);
select t.reddedilmeli('aynı şablondan aynı aya ikinci gider girilemez', $$
  insert into public.expenses (account_id, expense_date, amount, description, recurring_template_id)
  select account_id, '2026-03-20', amount, description, id from public.recurring_expense_templates$$);
select t.satir('sonraki aya girilebilir', 1, $$
  insert into public.expenses (account_id, expense_date, amount, description, recurring_template_id)
  select account_id, '2026-04-05', amount, description, id from public.recurring_expense_templates$$);
reset role;

-- ---------------------------------------------------------------------------
-- Muhasebe: tedarikçiyi görür ve girer; maaşı göremez
-- ---------------------------------------------------------------------------
select t.giris('b4');
set local role authenticated;
select t.satir('muhasebe tedarikçileri görür', 1, $$select 1 from public.vendors$$);
select t.satir('muhasebe maaşları göremez', 0, $$select 1 from public.salary_configs$$);
select t.satir('muhasebe maaş borçlarını göremez', 0, $$select 1 from public.payroll_entries$$);
select t.satir('muhasebe maaş ödemelerini göremez', 0, $$select 1 from public.payroll_payments$$);
select t.satir('muhasebe maaş ödemesinin defter satırını göremez', 0, $$
  select 1 from public.ledger_entries where entry_type = 'payroll_payment'$$);
select t.satir('muhasebe maaşların işlem kaydını göremez', 0, $$
  select 1 from public.activity_logs where table_name in ('salary_configs', 'payroll_entries', 'payroll_payments')$$);
select t.esit('muhasebe kasa bakiyesini yine de doğru görür', 40000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);
select t.satir('muhasebe faturasız kasanın bakiyesini göremez', 0, $$
  select 1 from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f002'$$);
select t.reddedilmeli('muhasebe maaş belirleyemez', $$
  insert into public.salary_configs (profile_id, valid_from, amount, account_kind)
  values ('00000000-0000-0000-0000-0000000000b4', '2026-01-01', 1, 'invoiced')$$);
select t.reddedilmeli('muhasebe maaş üretemez', $$select public.generate_payroll('2026-05-01')$$);
select t.esit('muhasebe hakediş üretebilir', 1, $$select (public.generate_vendor_accruals('2026-04-01') ->> 'created')::numeric$$);
reset role;

-- Satış: hiçbirini göremez; bakiye fonksiyonu izni olmayana boş döner
select t.giris('b3');
set local role authenticated;
select t.satir('satış tedarikçileri göremez', 0, $$select 1 from public.vendors$$);
select t.satir('satış kendi maaşını bu tablodan göremez', 0, $$select 1 from public.salary_configs$$);
select t.satir('bakiye fonksiyonu izni olmayana boş döner', 1, $$
  select 1 where private.account_balance('00000000-0000-0000-0000-00000000f001') is null$$);
reset role;

select set_config('request.jwt.claims', '', true);
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
