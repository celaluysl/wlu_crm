-- Müşteriye özel KDV oranı.
-- Bazı müşterilerde KDV oranı farklıdır. Oran müşteride bir kez yazılır; o müşterinin
-- yeni fiyat satırları oranı kendiliğinden buradan alır, böylece tek tek hatırlamak gerekmez.

alter table public.clients
  add column default_vat_rate numeric(5,2) check (default_vat_rate between 0 and 100);

comment on column public.clients.default_vat_rate is
  'Müşteriye özel KDV oranı. Boşsa hizmet kataloğundaki oran geçerlidir.';

grant insert (default_vat_rate), update (default_vat_rate) on public.clients to authenticated;

-- Oran artık sabit 20 varsayılanıyla değil, aşağıdaki sırayla belirlenir.
alter table public.client_service_prices alter column vat_rate drop default;

-- Fiyat satırının KDV alanlarını doldurur:
--   * Faturasız satırda KDV yoktur.
--   * Oran verilmediyse: müşterinin özel oranı, o da yoksa hizmet kataloğundaki oran.
--   * Tutarın KDV dahil mi hariç mi olduğu ayardan alınır; ayar seçilmemişse fiyat girilemez.
create or replace function private.set_price_vat_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting jsonb;
begin
  if new.account_kind = 'uninvoiced' then
    new.vat_rate := coalesce(new.vat_rate, 0);
    new.amount_includes_vat := true;
    return new;
  end if;

  if new.vat_rate is null then
    select coalesce(c.default_vat_rate, s.default_vat_rate) into new.vat_rate
    from public.client_services cs
    join public.clients c on c.id = cs.client_id
    join public.services s on s.id = cs.service_id
    where cs.id = new.client_service_id;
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

revoke all on function private.set_price_vat_mode() from public, anon, authenticated;
