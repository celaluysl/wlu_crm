-- Ay kapanışı, ortak payları ve kâr payı ödemesi kurallarının testi. Her şey tek işlemde çalışır ve sonunda geri alınır.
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
  ('00000000-0000-0000-0000-00000000f001', '2026-02-01', 100000, 'Açılış'),
  ('00000000-0000-0000-0000-00000000f002', '2026-02-01', 50000, 'Açılış');
insert into public.clients (id, name) values ('00000000-0000-0000-0000-00000000d001', 'Acme');
insert into public.partners (profile_id) values
  ('00000000-0000-0000-0000-0000000000b1'), ('00000000-0000-0000-0000-0000000000b2'), ('00000000-0000-0000-0000-0000000000b4');

select t.satir('RLS kapalı tablo yok', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity$$);
select t.satir('authenticated tablo düzeyinde yazma izni taşımaz', 0, $$
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE', 'TRUNCATE')$$);
select t.satir('kapanış tablolarına istemci yazamaz', 0, $$
  select 1 from information_schema.column_privileges
  where table_schema = 'public' and grantee = 'authenticated'
    and table_name in ('partner_shares', 'period_closes', 'profit_distributions', 'periods')
    and privilege_type in ('INSERT', 'UPDATE')$$);
select t.satir('görünümler okuyanın yetkisiyle çalışır', 0, $$
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and not coalesce(c.reloptions::text[] @> array['security_invoker=true'], false)$$);
select t.satir('anon hiçbir fonksiyonu çağıramaz', 0, $$
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')$$);

-- ---------------------------------------------------------------------------
-- Ortak
-- ---------------------------------------------------------------------------
select t.giris('b1');
set local role authenticated;

-- Ortak payları
select t.satir('pay tanımlı değilken ay kapatılamaz görünür', 1, $$
  select 1 where not (public.preview_period_close('2026-03-01') ->> 'can_close')::boolean$$);
select t.reddedilmeli('toplamı 100 olmayan pay reddedilir', $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 30}]')$$);
select t.reddedilmeli('aynı kişi iki kez yazılamaz', $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50},
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50}]')$$);
select t.reddedilmeli('ortak olmayana pay verilemez', $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50},
    {"profile_id": "00000000-0000-0000-0000-0000000000b3", "percent": 50}]')$$);
select t.reddedilmeli('pay tablosuna doğrudan yazılamaz', $$
  insert into public.partner_shares (valid_from, profile_id, share_percent)
  values ('2026-01-01', '00000000-0000-0000-0000-0000000000b1', 100)$$);
select t.satir('paylar belirlenir', 1, $$
  select public.set_partner_shares('2026-01-15', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b4", "percent": 33.34}]')$$);
select t.satir('paylar ayın ilk gününe yazılır', 3, $$select 1 from public.partner_shares where valid_from = '2026-01-01'$$);
select t.satir('aynı tarihli takım yenisiyle değişir', 1, $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b4", "percent": 33.34}]')$$);
select t.satir('aynı tarihli takım yeni satır üretmez', 3, $$select 1 from public.partner_shares$$);
select t.reddedilmeli('aynı ayın takımından ortak çıkarılamaz', $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 50}]')$$);
select t.satir('aynı ayın yüzdeleri güncellenir', 1, $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 40},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 30},
    {"profile_id": "00000000-0000-0000-0000-0000000000b4", "percent": 30}]')$$);
select t.esit('güncellenen yüzde yazılır', 40, $$
  select share_percent from public.partner_shares where profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.satir('yüzdeler eski hâline döner', 1, $$
  select public.set_partner_shares('2026-01-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 33.33},
    {"profile_id": "00000000-0000-0000-0000-0000000000b4", "percent": 33.34}]')$$);

-- Mart kayıtları
select t.satir('Mart alacakları girilir', 2, $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount, vat_rate, description) values
    ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-10', 'invoiced', 10000, 20, 'SEO'),
    ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-10', 'uninvoiced', 5000, 0, 'Elden')$$);
select t.esit('tahsil edilmeyen alacak kâra sayılmaz', 0, $$
  select (public.preview_period_close('2026-03-01') #>> '{totals,invoiced,service_income}')::numeric$$);
select t.esit('ayın alacağı bilgi olarak döner', 12000, $$
  select (public.preview_period_close('2026-03-01') #>> '{totals,invoiced,billed}')::numeric$$);
select t.satir('Mart tahsilatları girilir', 2, $$
  insert into public.payments (client_id, account_id, payment_date, amount) values
    ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000f001', '2026-03-15', 12000),
    ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000f002', '2026-03-15', 5000)$$);
select t.satir('Mart gideri girilir', 1, $$
  insert into public.expenses (account_id, expense_date, amount, description)
  values ('00000000-0000-0000-0000-00000000f001', '2026-03-12', 2000, 'Kira')$$);
select t.satir('Mart maaş borcu girilir', 1, $$
  insert into public.payroll_entries (profile_id, period_month, amount, account_kind, description)
  values ('00000000-0000-0000-0000-0000000000b2', '2026-03-01', 3000, 'invoiced', 'Maaş')$$);
select t.satir('tedarikçi eklenir', 1, $$insert into public.vendors (name) values ('Ajans X')$$);
select t.satir('Mart hakedişi elle girilir', 1, $$
  insert into public.vendor_accruals (vendor_id, period_month, amount, account_kind, description)
  select id, '2026-03-01', 1000, 'invoiced', 'Tek iş' from public.vendors$$);

-- Önizleme
select t.esit('faturalı kâr: 12000 - 2000 - 3000 - 1000', 6000, $$
  select (public.preview_period_close('2026-03-20') #>> '{totals,invoiced,profit}')::numeric$$);
select t.esit('faturasız kâr', 5000, $$
  select (public.preview_period_close('2026-03-01') #>> '{totals,uninvoiced,profit}')::numeric$$);
select t.satir('eksik yokken ay kapatılabilir görünür', 1, $$
  select 1 where (public.preview_period_close('2026-03-01') ->> 'can_close')::boolean$$);
select t.satir('önizleme hiçbir şey yazmaz', 0, $$select 1 from public.period_closes$$);

-- Eksik kontrolü
select t.satir('aylık tedarikçi işi eklenir', 1, $$
  insert into public.vendor_assignments (vendor_id, start_date, amount, account_kind, description)
  select id, '2026-01-01', 700, 'invoiced', 'İçerik' from public.vendors$$);
select t.satir('hakedişi üretilmemiş ay kapatılamaz görünür', 1, $$
  select 1 where not (public.preview_period_close('2026-03-01') ->> 'can_close')::boolean$$);
select t.satir('kontrol hakediş üretmez', 1, $$select 1 from public.vendor_accruals$$);
select t.reddedilmeli('eksiği olan ay kapatılamaz', $$select public.close_period('2026-03-01')$$);
select t.esit('eksik hakediş üretilir', 1, $$select (public.generate_vendor_accruals('2026-03-01') ->> 'created')::numeric$$);
select t.esit('faturalı kâr hakedişle düşer', 5300, $$
  select (public.preview_period_close('2026-03-01') #>> '{totals,invoiced,profit}')::numeric$$);
select t.reddedilmeli('bitmemiş ay kapatılamaz', $$select public.close_period(current_date)$$);

-- Kapanış
select t.satir('Mart kapanır', 1, $$select public.close_period('2026-03-15')$$);
select t.satir('ay kilitlenir', 1, $$select 1 from public.periods where month = '2026-03-01' and closed_at is not null$$);
select t.satir('her ortağa hesap türü başına pay yazılır', 6, $$select 1 from public.profit_distributions$$);
select t.esit('faturalı payların toplamı kâra eşittir', 5300, $$
  select sum(amount) from public.profit_distributions where account_kind = 'invoiced'$$);
select t.esit('faturasız payların toplamı kâra eşittir', 5000, $$
  select sum(amount) from public.profit_distributions where account_kind = 'uninvoiced'$$);
select t.esit('kuruş farkı son ortağa yazılır', 1667.00, $$
  select amount from public.profit_distributions
  where account_kind = 'uninvoiced' and profile_id = '00000000-0000-0000-0000-0000000000b4'$$);
select t.esit('ilk ortağın faturalı payı', 1766.49, $$
  select amount from public.profit_distributions
  where account_kind = 'invoiced' and profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.reddedilmeli('kapalı ay ikinci kez kapatılamaz', $$select public.close_period('2026-03-01')$$);

-- Kilit
select t.reddedilmeli('kapalı aya alacak eklenemez', $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount)
  values ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-20', 'invoiced', 100)$$);
select t.reddedilmeli('kapalı ayın alacağı iptal edilemez', $$
  update public.receivables set cancelled_at = now() where period_month = '2026-03-01' and account_kind = 'invoiced'$$);
select t.reddedilmeli('kapalı ayın alacak tutarı değiştirilemez', $$
  update public.receivables set net_amount = 1 where period_month = '2026-03-01' and account_kind = 'invoiced'$$);
select t.satir('kapalı ayın alacağının vadesi değiştirilebilir', 1, $$
  update public.receivables set due_date = '2026-04-30' where period_month = '2026-03-01' and account_kind = 'invoiced'$$);
select t.reddedilmeli('kapalı ayın maaş borcu iptal edilemez', $$
  update public.payroll_entries set cancelled_at = now() where period_month = '2026-03-01'$$);
select t.reddedilmeli('kapalı aya maaş borcu eklenemez', $$
  insert into public.payroll_entries (profile_id, period_month, amount, account_kind)
  values ('00000000-0000-0000-0000-0000000000b2', '2026-03-01', 10, 'invoiced')$$);
select t.reddedilmeli('kapalı ayın hakedişi değiştirilemez', $$
  update public.vendor_accruals set amount = 5 where period_month = '2026-03-01'$$);
select t.reddedilmeli('kapalı aya gider girilemez', $$
  insert into public.expenses (account_id, expense_date, amount, description)
  values ('00000000-0000-0000-0000-00000000f001', '2026-03-31', 10, 'Geç gider')$$);
select t.reddedilmeli('kapalı ay ve sonrası için pay değiştirilemez', $$
  select public.set_partner_shares('2026-03-01', '[{"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 100}]')$$);
select t.satir('kapalı aydan sonrası için pay belirlenir', 1, $$
  select public.set_partner_shares('2026-04-01', '[
    {"profile_id": "00000000-0000-0000-0000-0000000000b1", "percent": 50},
    {"profile_id": "00000000-0000-0000-0000-0000000000b2", "percent": 50}]')$$);
select t.satir('kapalı ayın tahsilatı sonraki aya girilir', 1, $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000f001', '2026-04-02', 12000)$$);

-- Kâr payı ödemesi
select t.satir('kâr payı ödenir', 1, $$
  insert into public.profit_payouts (profit_distribution_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-04-05', 1000 from public.profit_distributions
  where account_kind = 'invoiced' and profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.esit('kâr payı ödemesi kasadan çıkar', 121000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);
select t.reddedilmeli('kâr payının kalanından fazlası ödenemez', $$
  insert into public.profit_payouts (profit_distribution_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-04-06', 800 from public.profit_distributions
  where account_kind = 'invoiced' and profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.reddedilmeli('faturalı kâr payı faturasız kasadan ödenemez', $$
  insert into public.profit_payouts (profit_distribution_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f002', '2026-04-06', 100 from public.profit_distributions
  where account_kind = 'invoiced' and profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.esit('kalan pay hesaplanır', 766.49, $$
  select b.remaining_amount from public.profit_distribution_balances b
  join public.profit_distributions d on d.id = b.profit_distribution_id
  where d.account_kind = 'invoiced' and d.profile_id = '00000000-0000-0000-0000-0000000000b1'$$);

-- Yeniden açma
select t.reddedilmeli('kâr payı ödenmişken ay açılamaz', $$select public.reopen_period('2026-03-01', 'Düzeltme')$$);
select t.satir('kâr payı ödemesi iptal edilir', 1, $$
  update public.profit_payouts set voided_at = now(), void_reason = 'Yanlış'$$);
select t.esit('iptal kasaya geri yazar', 122000, $$
  select balance from public.account_balances where account_id = '00000000-0000-0000-0000-00000000f001'$$);
select t.reddedilmeli('neden yazılmadan ay açılamaz', $$select public.reopen_period('2026-03-01', '  ')$$);
select t.reddedilmeli('kapalı olmayan ay açılamaz', $$select public.reopen_period('2026-05-01', 'Deneme')$$);
select t.satir('ay yeniden açılır', 1, $$select public.reopen_period('2026-03-10', 'Unutulan alacak')$$);
select t.satir('ayın kilidi kalkar', 1, $$select 1 from public.periods where month = '2026-03-01' and closed_at is null$$);
select t.satir('eski kapanış silinmez, geçersiz işaretlenir', 1, $$
  select 1 from public.period_closes where not is_valid and invalidate_reason = 'Unutulan alacak'$$);
select t.reddedilmeli('geçersiz kapanışın kâr payı ödenemez', $$
  insert into public.profit_payouts (profit_distribution_id, account_id, payment_date, amount)
  select id, '00000000-0000-0000-0000-00000000f001', '2026-04-06', 10 from public.profit_distributions
  where account_kind = 'invoiced' and profile_id = '00000000-0000-0000-0000-0000000000b1'$$);
select t.satir('açılan aya alacak eklenir', 1, $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount, description)
  values ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-20', 'invoiced', 100, 'Unutulan')$$);
select t.satir('açılan aya tahsilat eklenir', 1, $$
  insert into public.payments (client_id, account_id, payment_date, amount)
  values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000f001', '2026-03-20', 100)$$);
select t.satir('ay yeniden kapanır', 1, $$select public.close_period('2026-03-01')$$);
select t.satir('geçerli kapanış tektir', 1, $$select 1 from public.period_closes where is_valid$$);
select t.satir('iki kapanış kaydı da durur', 2, $$select 1 from public.period_closes$$);
select t.esit('yeni kapanış yeni kârı dağıtır', 5400, $$
  select sum(d.amount) from public.profit_distributions d
  join public.period_closes c on c.id = d.period_close_id
  where c.is_valid and d.account_kind = 'invoiced'$$);

-- ---------------------------------------------------------------------------
-- Muhasebe: kapanışı, payları ve kâr payı ödemelerini göremez
-- ---------------------------------------------------------------------------
select t.giris('b4');
set local role authenticated;
select t.satir('muhasebe kapanışları göremez', 0, $$select 1 from public.period_closes$$);
select t.satir('muhasebe kâr dağıtımını göremez', 0, $$select 1 from public.profit_distributions$$);
select t.satir('muhasebe ortak paylarını göremez', 0, $$select 1 from public.partner_shares$$);
select t.satir('muhasebe kâr payı ödemelerini göremez', 0, $$select 1 from public.profit_payouts$$);
select t.satir('muhasebe kâr payı ödemesinin defter satırını göremez', 0, $$
  select 1 from public.ledger_entries where entry_type = 'profit_payout'$$);
select t.satir('muhasebe kapanışın işlem kaydını göremez', 0, $$
  select 1 from public.activity_logs
  where table_name in ('partner_shares', 'period_closes', 'profit_distributions', 'profit_payouts')$$);
select t.satir('muhasebe ayın kapalı olduğunu görür', 1, $$
  select 1 from public.periods where month = '2026-03-01' and closed_at is not null$$);
select t.reddedilmeli('muhasebe önizleme yapamaz', $$select public.preview_period_close('2026-04-01')$$);
select t.reddedilmeli('muhasebe ay kapatamaz', $$select public.close_period('2026-04-01')$$);
select t.reddedilmeli('muhasebe ay açamaz', $$select public.reopen_period('2026-03-01', 'Deneme')$$);
select t.reddedilmeli('muhasebe pay belirleyemez', $$
  select public.set_partner_shares('2026-06-01', '[{"profile_id": "00000000-0000-0000-0000-0000000000b4", "percent": 100}]')$$);
select t.reddedilmeli('muhasebe kapalı aya alacak ekleyemez', $$
  insert into public.receivables (client_id, period_month, due_date, account_kind, net_amount)
  values ('00000000-0000-0000-0000-00000000d001', '2026-03-01', '2026-03-20', 'invoiced', 100)$$);

-- ---------------------------------------------------------------------------
-- Yönetici
-- ---------------------------------------------------------------------------
select t.giris('b2');
set local role authenticated;
select t.reddedilmeli('yönetici ay kapatamaz', $$select public.close_period('2026-04-01')$$);
select t.reddedilmeli('yönetici ay açamaz', $$select public.reopen_period('2026-03-01', 'Deneme')$$);
select t.satir('yönetici kendi kâr payını da göremez', 0, $$select 1 from public.profit_distributions$$);

reset role;
do $$ begin raise notice 'BÜTÜN TESTLER GEÇTİ'; end $$;
rollback;
