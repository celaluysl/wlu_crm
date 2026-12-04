-- Kasa hedefi, hizmette ödeme vadesi ve gider kalemi türü kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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

-- Kullanıcılar: b1 ortak, b4 muhasebe
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'ortak@test.local', '{"full_name": "Ortak"}'),
  ('00000000-0000-0000-0000-0000000000b4', 'muhasebe@test.local', '{"full_name": "Muhasebe"}');
insert into public.profile_roles (profile_id, role_id)
select u.id::uuid, r.id from (values
  ('00000000-0000-0000-0000-0000000000b1', 'partner'),
  ('00000000-0000-0000-0000-0000000000b4', 'accounting')
) as u (id, role_key) join public.roles r on r.key = u.role_key;
insert into public.partners (profile_id) values ('00000000-0000-0000-0000-0000000000b1');
update public.app_settings set value = 'false' where key = 'prices_include_vat';

insert into public.accounts (id, name, kind, account_kind) values
  ('00000000-0000-0000-0000-00000000f001', 'Banka', 'bank', 'invoiced'),
  ('00000000-0000-0000-0000-00000000f002', 'Elden', 'cash', 'uninvoiced');
insert into public.clients (id, name) values ('00000000-0000-0000-0000-00000000d001', 'Acme');
insert into public.services (id, name, default_vat_rate) values ('00000000-0000-0000-0000-00000000e001', 'SEO', 20);

select t.giris('b1');
set local role authenticated;

select t.satir('paylar belirlenir', 1, $$
  select public.set_partner_shares('2026-01-01', '[{"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 100}]')$$);

-- Kasa hedefi
select t.reddedilmeli('eksi hedef reddedilir', $$
  update public.accounts set target_balance = -1 where id = '00000000-0000-0000-0000-00000000f001'$$);
select t.satir('kasaya hedef yazılır', 1, $$
  update public.accounts set target_balance = 100000 where id = '00000000-0000-0000-0000-00000000f001'$$);

-- Mayıs: kâr 60.000, kasa boş. Tamamı kasada kalır.
select t.satir('Mayıs geliri girilir', 2, $$
  insert into public.other_incomes (account_id, income_date, amount, description) values
    ('00000000-0000-0000-0000-00000000f001', '2026-05-10', 60000, 'Gelir'),
    ('00000000-0000-0000-0000-00000000f002', '2026-05-10', 8000, 'Gelir')$$);
select t.esit('Mayıs: kârın tamamı kasada bırakılır', 60000, $$
  select (public.preview_period_close('2026-05-01') #>> '{totals,invoiced,reserve}')::numeric$$);
select t.esit('Mayıs: bölünecek tutar sıfır', 0, $$
  select (public.preview_period_close('2026-05-01') #>> '{totals,invoiced,distributable}')::numeric$$);
select t.esit('hedefi olmayan türde kârın tamamı bölünür', 8000, $$
  select (public.preview_period_close('2026-05-01') #>> '{totals,uninvoiced,distributable}')::numeric$$);
select t.satir('Mayıs kapanır', 1, $$select public.close_period('2026-05-01')$$);
select t.esit('Mayıs payı: faturalı sıfır', 0, $$
  select amount from public.profit_distributions where period_month = '2026-05-01' and account_kind = 'invoiced'$$);
select t.esit('Mayıs payı: faturasız 8.000', 8000, $$
  select amount from public.profit_distributions where period_month = '2026-05-01' and account_kind = 'uninvoiced'$$);

-- Haziran: kâr 70.000, kasada 60.000 var. 40.000 kasaya, 30.000 ortaklara.
select t.satir('Haziran geliri girilir', 1, $$
  insert into public.other_incomes (account_id, income_date, amount, description) values
    ('00000000-0000-0000-0000-00000000f001', '2026-06-10', 70000, 'Gelir')$$);
select t.esit('Haziran: kasaya 40.000 ayrılır', 40000, $$
  select (public.preview_period_close('2026-06-01') #>> '{totals,invoiced,reserve}')::numeric$$);
select t.esit('Haziran: 30.000 bölünür', 30000, $$
  select (public.preview_period_close('2026-06-01') #>> '{totals,invoiced,distributable}')::numeric$$);
select t.esit('faturasızda ödenmemiş eski pay kasadan düşülür', 8000, $$
  select (public.preview_period_close('2026-06-01') #>> '{totals,uninvoiced,owed}')::numeric$$);
select t.satir('Haziran kapanır', 1, $$select public.close_period('2026-06-01')$$);
select t.esit('Haziran payı 30.000', 30000, $$
  select amount from public.profit_distributions where period_month = '2026-06-01' and account_kind = 'invoiced'$$);

-- Temmuz: kasa dolu. Ödenmemiş maaş ve ödenmemiş Haziran payı kasadan sayılmaz.
select t.satir('Temmuz geliri girilir', 1, $$
  insert into public.other_incomes (account_id, income_date, amount, description) values
    ('00000000-0000-0000-0000-00000000f001', '2026-07-10', 20000, 'Gelir')$$);
select t.satir('Temmuz maaş borcu girilir', 1, $$
  insert into public.payroll_entries (profile_id, period_month, amount, account_kind, description)
  values ('00000000-0000-0000-0000-0000000000b4', '2026-07-01', 5000, 'invoiced', 'Ek ödeme')$$);
select t.esit('Temmuz: kâr 15.000', 15000, $$
  select (public.preview_period_close('2026-07-01') #>> '{totals,invoiced,profit}')::numeric$$);
select t.esit('Temmuz: borçlar 35.000', 35000, $$
  select (public.preview_period_close('2026-07-01') #>> '{totals,invoiced,owed}')::numeric$$);
select t.esit('Temmuz: kasa dolu, ayrılan yok', 0, $$
  select (public.preview_period_close('2026-07-01') #>> '{totals,invoiced,reserve}')::numeric$$);
select t.esit('Temmuz: kârın tamamı bölünür', 15000, $$
  select (public.preview_period_close('2026-07-01') #>> '{totals,invoiced,distributable}')::numeric$$);

-- Zarar ayında kasaya ayrılmaz.
select t.satir('hedef yükseltilir', 1, $$
  update public.accounts set target_balance = 500000 where id = '00000000-0000-0000-0000-00000000f001'$$);
select t.satir('Ağustos gideri girilir', 1, $$
  insert into public.expenses (account_id, expense_date, amount, description)
  values ('00000000-0000-0000-0000-00000000f001', '2026-08-05', 1000, 'Kira')$$);
select t.esit('zarar ayında ayrılan sıfır', 0, $$
  select (public.preview_period_close('2026-08-01') #>> '{totals,invoiced,reserve}')::numeric$$);
select t.esit('zarar ortaklara yansır', -1000, $$
  select (public.preview_period_close('2026-08-01') #>> '{totals,invoiced,distributable}')::numeric$$);

-- Hizmette ödeme vadesi
select t.reddedilmeli('eksi vade reddedilir', $$
  insert into public.client_services (client_id, service_id, start_date, billing_period, payment_due_days)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', '2026-09-01', 'monthly', -1)$$);
select t.reddedilmeli('bilinmeyen doğuş zamanı reddedilir', $$
  insert into public.client_services (client_id, service_id, start_date, billing_period, bills_at)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', '2026-09-01', 'monthly', 'ortasi')$$);
reset role;
insert into public.client_services (id, client_id, service_id, name, start_date, billing_period) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', 'Başta', '2026-09-01', 'monthly'),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', 'Sonda', '2026-09-01', 'monthly'),
  ('00000000-0000-0000-0000-00000000c003', '00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', 'Varsayılan', '2026-09-01', 'monthly');
set local role authenticated;
select t.satir('vade yazılır', 1, $$
  update public.client_services set payment_due_days = 7 where id = '00000000-0000-0000-0000-00000000c001'$$);
select t.satir('dönem sonu ve vade yazılır', 1, $$
  update public.client_services set payment_due_days = 10, bills_at = 'period_end' where id = '00000000-0000-0000-0000-00000000c002'$$);
select t.satir('vadeli hizmet eklenir', 1, $$
  insert into public.client_services (client_id, service_id, start_date, billing_period, payment_due_days, bills_at, is_white_label)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000e001', '2027-01-01', 'monthly', 15, 'period_end', true)$$);
select t.satir('fiyatlar girilir', 3, $$
  insert into public.client_service_prices (client_service_id, valid_from, amount, account_kind) values
    ('00000000-0000-0000-0000-00000000c001', '2026-09-01', 1000, 'invoiced'),
    ('00000000-0000-0000-0000-00000000c002', '2026-09-01', 1000, 'invoiced'),
    ('00000000-0000-0000-0000-00000000c003', '2026-09-01', 1000, 'invoiced')$$);
select t.esit('Eylül alacakları üretilir', 3, $$select (public.generate_receivables('2026-09-01') ->> 'created')::numeric$$);
select t.satir('dönem başı + 7 gün', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000c001' and due_date = '2026-09-08'$$);
select t.satir('dönem sonu + 10 gün', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000c002' and due_date = '2026-10-10'$$);
select t.satir('varsayılan: dönemin ilk günü', 1, $$
  select 1 from public.receivables where client_service_id = '00000000-0000-0000-0000-00000000c003' and due_date = '2026-09-01'$$);
select t.satir('white-label işaretlenir', 1, $$
  update public.client_services set is_white_label = true where id = '00000000-0000-0000-0000-00000000c001'$$);

-- Gider kalemi
select t.reddedilmeli('bilinmeyen kalem türü reddedilir', $$
  insert into public.recurring_expense_templates (description, account_id, amount, day_of_month, frequency)
  values ('Kira', '00000000-0000-0000-0000-00000000f001', 100, 1, 'haftalik')$$);
select t.satir('ihtiyaca göre kalem açılır', 1, $$
  insert into public.recurring_expense_templates (description, account_id, amount, day_of_month, frequency)
  values ('Yemek', '00000000-0000-0000-0000-00000000f001', 100, 1, 'on_demand')$$);
select t.satir('kalem pasife alınır', 1, $$
  update public.recurring_expense_templates set is_active = false where description = 'Yemek'$$);

-- Aylık özetler
select t.esit('defter özeti: Haziran geliri', 70000, $$
  select total from public.ledger_monthly_totals
  where month = '2026-06-01' and account_kind = 'invoiced' and entry_type = 'other_income'$$);
select t.esit('gider özeti: Ağustos', 1000, $$
  select total from public.expense_monthly_totals where month = '2026-08-01' and account_kind = 'invoiced'$$);

-- Muhasebe
select t.giris('b4');
set local role authenticated;
select t.satir('muhasebe kasa hedefini görür', 1, $$
  select 1 from public.accounts where id = '00000000-0000-0000-0000-00000000f001' and target_balance = 500000$$);

select t.satir('muhasebe faturasız özeti göremez', 0, $$
  select 1 from public.ledger_monthly_totals where account_kind = 'uninvoiced'$$);

reset role;
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
