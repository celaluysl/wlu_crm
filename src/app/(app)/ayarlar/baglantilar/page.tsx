import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { testIntegration, updateIntegrationSecret, updateMailFrom } from "@/features/settings/actions";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";
import { INTEGRATIONS, integrationsReady } from "@/lib/integrations";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bağlantılar" };

export default async function IntegrationsPage() {
  const user = await requireUser();
  if (!can(user, "settings.manage")) {
    return (
      <>
        <PageHeader title="Ayarlar" />
        <NoPermission />
      </>
    );
  }
  const supabase = await createClient();
  const [secrets, mailFrom] = await Promise.all([
    supabase.from("integration_secrets").select("key, hint, updated_at, editor:profiles!integration_secrets_updated_by_fkey(full_name)"),
    supabase.from("app_settings").select("value").eq("key", "mail_from").maybeSingle(),
  ]);
  if (secrets.error) throw new Error(secrets.error.message);
  const ready = integrationsReady();
  const from = typeof mailFrom.data?.value === "string" ? mailFrom.data.value : "";

  return (
    <>
      <PageHeader title="Ayarlar" description="Dış hizmetlerin anahtarları. Anahtar şifrelenerek saklanır ve bir daha gösterilmez." />
      <SettingsNav />
      {!ready ? (
        <p className="mb-4 max-w-2xl rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Sunucuda CREDENTIALS_KEY ve SUPABASE_SECRET_KEY tanımlı değil; bunlar olmadan anahtar saklanamaz.
        </p>
      ) : null}
      <div className="flex max-w-2xl flex-col gap-4">
        {INTEGRATIONS.map((integration) => {
          const row = secrets.data.find((s) => s.key === integration.key);
          const saved = Boolean(row?.hint);
          const fromEnv = !saved && Boolean(process.env[integration.env]);
          return (
            <section key={integration.key} className="rounded-lg border border-slate-200 p-4">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{integration.label}</h2>
                {saved ? (
                  <Badge className="bg-emerald-100 text-emerald-800">Kayıtlı · …{row?.hint}</Badge>
                ) : fromEnv ? (
                  <Badge className="bg-sky-100 text-sky-800">Sunucu ayarından geliyor</Badge>
                ) : (
                  <Badge>Girilmedi</Badge>
                )}
              </div>
              <p className="mb-3 text-xs text-slate-500">
                {integration.note}
                {saved && row ? ` Son değişiklik: ${formatDateTime(row.updated_at)}${row.editor?.full_name ? `, ${row.editor.full_name}` : ""}.` : ""}
              </p>
              <ActionForm action={updateIntegrationSecret} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="key" value={integration.key} />
                <div className="min-w-64 flex-1">
                  <Field
                    id={`secret-${integration.key}`}
                    name="secret"
                    label={saved ? "Yeni anahtar" : "Anahtar"}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={`${integration.prefix}…`}
                    required
                  />
                </div>
                <SubmitButton size="sm">{saved ? "Değiştir" : "Kaydet"}</SubmitButton>
              </ActionForm>
              {saved || fromEnv ? (
                <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-slate-200 pt-3">
                  <ActionForm action={testIntegration}>
                    <input type="hidden" name="key" value={integration.key} />
                    <SubmitButton variant="secondary" size="sm">
                      {integration.key === "resend_api_key" ? "Bana deneme e-postası gönder" : "Anahtarı dene"}
                    </SubmitButton>
                  </ActionForm>
                  {saved ? (
                    <ActionForm action={updateIntegrationSecret}>
                      <input type="hidden" name="key" value={integration.key} />
                      <input type="hidden" name="intent" value="clear" />
                      <SubmitButton variant="ghost" size="sm">
                        Anahtarı kaldır
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })}

        <section className="rounded-lg border border-slate-200 p-4">
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Gönderen adresi</h2>
          <p className="mb-3 text-xs text-slate-500">
            Bildirim e-postaları bu adresten gider. Alan adı Resend&apos;de doğrulanmış olmalı. Resend anahtarı ve bu adres doluysa
            görev atama, bahsetme ve hatırlatma bildirimleri e-postayla da gönderilir.
          </p>
          <ActionForm action={updateMailFrom} className="flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1">
              <Field
                id="mail_from"
                label="Adres"
                defaultValue={from}
                autoComplete="off"
                spellCheck={false}
                placeholder="Welistup CRM <bildirim@alanadi.com>"
              />
            </div>
            <SubmitButton size="sm">Kaydet</SubmitButton>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
