-- Aşama 4 (devam): ortak paylarını belirleme.
-- Değerler: [{"profile_id": "...", "percent": 33.33}, ...]. Takım tek işlemde yazılır; toplam tam 100 olmalıdır.
-- Pay satırı silinmez. Aynı ay için yeniden çağrılırsa yüzdeler güncellenir ve yeni ortak eklenir;
-- bir ortağı takımdan çıkarmak için sonraki bir aydan itibaren yeni takım tanımlanır.

create function public.set_partner_shares(p_valid_from date, p_shares jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_valid_from)::date;
  v_total numeric;
  v_count integer;
  v_distinct integer;
begin
  if not private.has_permission('period.close') then
    raise exception 'Ortak paylarını belirlemek için izniniz yok' using errcode = '42501';
  end if;
  if exists (select 1 from public.periods where month >= v_from and closed_at is not null) then
    raise exception 'Bu tarihte ya da sonrasında kapalı ay var; paylar ancak daha sonraki bir aydan itibaren değişir'
      using errcode = 'P0001';
  end if;
  select sum((s ->> 'percent')::numeric), count(*), count(distinct s ->> 'profile_id')
    into v_total, v_count, v_distinct
  from jsonb_array_elements(p_shares) s;
  if coalesce(v_count, 0) = 0 or v_count <> v_distinct then
    raise exception 'Her ortak bir kez yazılmalı' using errcode = 'P0001';
  end if;
  if v_total is distinct from 100 then
    raise exception 'Payların toplamı tam 100 olmalı (şu an %)', coalesce(v_total, 0) using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_shares) s
    left join public.partners o on o.profile_id = (s ->> 'profile_id')::uuid
      and o.is_active and o.archived_at is null
    where o.id is null
  ) then
    raise exception 'Pay yalnızca ortak olarak kayıtlı kişiye verilir' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.partner_shares ps
    where ps.valid_from = v_from and not exists (
      select 1 from jsonb_array_elements(p_shares) s where (s ->> 'profile_id')::uuid = ps.profile_id)
  ) then
    raise exception 'Bu ayın takımından ortak çıkarılamaz; sonraki bir aydan itibaren yeni paylar tanımlayın'
      using errcode = 'P0001';
  end if;

  update public.partner_shares ps
  set share_percent = (s ->> 'percent')::numeric
  from jsonb_array_elements(p_shares) s
  where ps.valid_from = v_from and ps.profile_id = (s ->> 'profile_id')::uuid;

  insert into public.partner_shares (valid_from, profile_id, share_percent)
  select v_from, (s ->> 'profile_id')::uuid, (s ->> 'percent')::numeric
  from jsonb_array_elements(p_shares) s
  where not exists (
    select 1 from public.partner_shares ps
    where ps.valid_from = v_from and ps.profile_id = (s ->> 'profile_id')::uuid);
end;
$$;

revoke all on function public.set_partner_shares(date, jsonb) from public, anon, authenticated;
grant execute on function public.set_partner_shares(date, jsonb) to authenticated;
