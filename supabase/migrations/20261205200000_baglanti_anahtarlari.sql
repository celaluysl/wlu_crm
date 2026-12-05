-- Dış hizmet anahtarları (yapay zekâ, e-posta) Ayarlar > Bağlantılar sayfasından girilir.
-- Anahtar veritabanına şifrelenmiş gelir (uygulama AES-256-GCM ile şifreler; şifreleme anahtarı CREDENTIALS_KEY
-- yalnızca sunucudadır). Şifreli metin sütununu kullanıcılar okuyamaz; ekranda yalnızca son dört karakter görünür.
-- Hangi anahtarların olduğu kodda sabittir; satırlar migration ile eklenir, ekrandan yalnızca değer değişir.

create table public.integration_secrets (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('anthropic_api_key', 'resend_api_key')),
  secret_cipher text check (secret_cipher is null or secret_cipher like 'v1:%'),
  hint text check (hint is null or length(hint) <= 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  constraint integration_secrets_hint_with_cipher check ((secret_cipher is null) = (hint is null))
);
create index integration_secrets_created_by_idx on public.integration_secrets (created_by);
create index integration_secrets_updated_by_idx on public.integration_secrets (updated_by);

insert into public.integration_secrets (key) values ('anthropic_api_key'), ('resend_api_key');

insert into public.app_settings (key, value, description) values
  ('mail_from', 'null', 'Bildirim e-postalarının gönderen adresi (Resend''de doğrulanmış alan adından)');

-- Kimin değiştirdiği sunucuda yazılır.
create function private.integration_secret_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

-- İşlem kaydı: anahtarın kendisi (şifreli hâli de) kayda yazılmaz; yalnızca değiştiği ve son dört karakteri yazılır.
create function private.log_integration_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_skip text[] := array['secret_cipher', 'updated_at'];
begin
  if new.secret_cipher is not distinct from old.secret_cipher then
    return null;
  end if;
  insert into public.activity_logs (actor_id, action, table_name, record_id, old_data, new_data, required_permission)
  values ((select auth.uid()), 'update', tg_table_name, new.id, to_jsonb(old) - v_skip, to_jsonb(new) - v_skip, 'settings.manage');
  return null;
end;
$$;

create trigger set_audit_fields before insert or update on public.integration_secrets
  for each row execute function private.set_audit_fields();
create trigger integration_secret_guard before update on public.integration_secrets
  for each row execute function private.integration_secret_guard();
create trigger log_integration_secret after update on public.integration_secrets
  for each row execute function private.log_integration_secret();

alter table public.integration_secrets enable row level security;
revoke all on public.integration_secrets from public, anon, authenticated;
grant select (id, key, hint, updated_at, updated_by) on public.integration_secrets to authenticated;
grant update (secret_cipher, hint) on public.integration_secrets to authenticated;

create policy integration_secrets_select on public.integration_secrets for select to authenticated
  using ((select private.has_permission('settings.manage')));
create policy integration_secrets_update on public.integration_secrets for update to authenticated
  using ((select private.has_permission('settings.manage')))
  with check ((select private.has_permission('settings.manage')));

-- Şifreli metni yalnızca uygulama sunucusu (service_role) okur; çözmek için ayrıca CREDENTIALS_KEY gerekir.
create function public.integration_secret_cipher(p_key text)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select s.secret_cipher from public.integration_secrets s where s.key = p_key;
$$;

revoke all on function public.integration_secret_cipher(text) from public, anon, authenticated;
grant execute on function public.integration_secret_cipher(text) to service_role;
revoke all on function private.integration_secret_guard(), private.log_integration_secret() from public, anon, authenticated;
