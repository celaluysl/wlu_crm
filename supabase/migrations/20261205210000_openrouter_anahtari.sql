-- Yapay zekâ ile içerik taslağı OpenRouter üzerinden çalışır; anahtarı Ayarlar > Bağlantılar sayfasından girilir.
-- Anthropic satırı kullanılmaz ama silinmez.

alter table public.integration_secrets
  drop constraint integration_secrets_key_check,
  add constraint integration_secrets_key_check check (key in ('anthropic_api_key', 'resend_api_key', 'openrouter_api_key'));

insert into public.integration_secrets (key) values ('openrouter_api_key');

update public.app_settings
set value = '"anthropic/claude-sonnet-5.5"',
    description = 'İçerik taslağı üretirken kullanılan yapay zekâ modeli (OpenRouter model adı)'
where key = 'ai_model';
