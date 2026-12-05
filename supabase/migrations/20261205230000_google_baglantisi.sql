-- Google bağlantısı (Search Console ve Analytics). Ajansın Google hesabı bir kez bağlanır; o hesabın eriştiği
-- siteler ve Analytics mülkleri okunur. Üç değer şifreli saklanır: OAuth istemci kimliği, istemci gizli anahtarı ve
-- bağlantı kurulunca Google'ın verdiği yenileme anahtarı (refresh token). Bağlanan hesabın adresi ayarlarda durur.

alter table public.integration_secrets
  drop constraint integration_secrets_key_check,
  add constraint integration_secrets_key_check check (key in (
    'anthropic_api_key', 'resend_api_key', 'openrouter_api_key',
    'google_client_id', 'google_client_secret', 'google_refresh_token'
  ));

insert into public.integration_secrets (key) values ('google_client_id'), ('google_client_secret'), ('google_refresh_token');

insert into public.app_settings (key, value, description) values
  ('google_account', '""', 'Search Console ve Analytics için bağlanan Google hesabının adresi');
