import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { disconnectGoogle, testIntegration, updateIntegrationSecret, updateMailFrom } from "@/features/settings/actions";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";
import { GOOGLE_CALLBACK_PATH, googleClientReady, listAnalyticsProperties, listSearchConsoleSites } from "@/lib/google";
import { GOOGLE_CLIENT_FIELDS, INTEGRATIONS, integrationsReady } from "@/lib/integrations";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bağlantılar" };

// Google'dan dönüşte adres çubuğundaki sonuca göre gösterilen ileti.
const GOOGLE_RESULTS: Record<string, { kind: "error" | "success"; text: string }> = {
  baglandi: { kind: "success", text: "Google hesabı bağlandı." },
  vazgecildi: { kind: "error", text: "Google izin ekranında vazgeçildi; bağlantı kurulmadı." },
  gecersiz: { kind: "error", text: "Bağlantı isteği doğrulanamadı. Yeniden deneyin." },
  token: { kind: "error", text: "Google bağlantıyı kabul etmedi. İstemci kimliğini, gizli anahtarı ve Google'a yazdığınız dönüş adresini kontrol edin." },
  scope: { kind: "error", text: "İzin ekranında Search Console ve Analytics kutularının ikisi de işaretlenmeli. Yeniden bağlanın." },
  save: { kind: "error", text: "Bağlantı kaydedilemedi." },
  eksik: { kind: "error", text: "Önce istemci kimliğini ve gizli anahtarı kaydedin." },
  izin: { kind: "error", text: "Bu işlem için izniniz yok." },
};

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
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

  const googleResult = GOOGLE_RESULTS[(await searchParams).google ?? ""];
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  const callbackUrl = `${protocol}://${host}${GOOGLE_CALLBACK_PATH}`;
  const googleConnected = Boolean(secrets.data.find((s) => s.key === "google_refresh_token")?.hint);
  const [googleReady, googleAccount, sites, properties] = await Promise.all([
    googleClientReady(),
    supabase.from("app_settings").select("value").eq("key", "google_account").maybeSingle(),
    googleConnected ? listSearchConsoleSites() : null,
    googleConnected ? listAnalyticsProperties() : null,
  ]);
  const account = typeof googleAccount.data?.value === "string" ? googleAccount.data.value : "";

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
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Google: Search Console ve Analytics</h2>
            {googleConnected ? (
              <Badge className="bg-emerald-100 text-emerald-800">Bağlı{account ? ` · ${account}` : ""}</Badge>
            ) : (
              <Badge>Bağlı değil</Badge>
            )}
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Ajansın Google hesabı bir kez bağlanır; o hesabın eriştiği siteler ve Analytics mülkleri okunur. Yalnızca okuma izni istenir.
            Müşteri hesaplarında ayrıca bir şey yapmak gerekmez; müşterinin sitesi bu hesaba Search Console ve Analytics&apos;te kullanıcı
            olarak eklenmiş olmalıdır.
          </p>
          {googleResult ? (
            <div className="mb-3">
              <Alert kind={googleResult.kind}>{googleResult.text}</Alert>
            </div>
          ) : null}

          <details className="mb-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700" open={!googleReady}>
            <summary className="cursor-pointer font-medium text-slate-900">Google tarafında yapılacaklar (bir kez)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>console.cloud.google.com adresinde ajansın Google hesabıyla bir proje açın.</li>
              <li>
                &quot;API&apos;ler ve Hizmetler &gt; Kitaplık&quot; bölümünden şu üçünü etkinleştirin: Google Search Console API, Google Analytics
                Data API, Google Analytics Admin API.
              </li>
              <li>
                &quot;OAuth izin ekranı&quot;nı doldurun. Hesap Google Workspace ise kullanıcı türü &quot;Dahili&quot; seçilir. Değilse
                &quot;Harici&quot; seçin, uygulamayı &quot;Üretimde&quot; durumuna alın; &quot;Test&quot; durumunda bağlantı 7 günde bir düşer.
              </li>
              <li>
                &quot;Kimlik bilgileri &gt; Kimlik bilgisi oluştur &gt; OAuth istemci kimliği&quot;: tür &quot;Web uygulaması&quot;. &quot;Yetkili
                yönlendirme URI&apos;leri&quot;ne şunu ekleyin:
                <code className="mt-1 block break-all rounded bg-white px-2 py-1 text-slate-900">{callbackUrl}</code>
                CRM canlıya alınınca canlı adresle aynı satır bir kez daha eklenir.
              </li>
              <li>Oluşan istemci kimliğini ve gizli anahtarı aşağıya girin, sonra &quot;Google hesabını bağla&quot;ya basın.</li>
            </ol>
          </details>

          <div className="flex flex-col gap-3">
            {GOOGLE_CLIENT_FIELDS.map((field) => {
              const row = secrets.data.find((s) => s.key === field.key);
              const saved = Boolean(row?.hint);
              return (
                <ActionForm key={field.key} action={updateIntegrationSecret} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="key" value={field.key} />
                  <div className="min-w-64 flex-1">
                    <Field
                      id={`secret-${field.key}`}
                      name="secret"
                      label={saved ? `${field.label} · kayıtlı …${row?.hint}` : field.label}
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={field.prefix ? `${field.prefix}…` : `…${field.suffix}`}
                      required
                    />
                  </div>
                  <SubmitButton size="sm" variant={saved ? "secondary" : "primary"}>
                    {saved ? "Değiştir" : "Kaydet"}
                  </SubmitButton>
                </ActionForm>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-slate-200 pt-3">
            {googleReady ? (
              // Sayfa değil yönlendirme adresi olduğu için düz bağlantıdır.
              <a href="/ayarlar/baglantilar/google" className={buttonClass(googleConnected ? "secondary" : "primary", "sm")}>
                {googleConnected ? "Başka hesapla yeniden bağla" : "Google hesabını bağla"}
              </a>
            ) : (
              <p className="text-xs text-slate-500">Bağlanmak için önce iki değeri kaydedin.</p>
            )}
            {googleConnected ? (
              <ActionForm action={disconnectGoogle}>
                <SubmitButton variant="ghost" size="sm">
                  Bağlantıyı kes
                </SubmitButton>
              </ActionForm>
            ) : null}
          </div>

          {googleConnected ? (
            <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Search Console siteleri{sites ? ` (${sites.length})` : ""}</h3>
                {sites ? (
                  <ul className="mt-1 max-h-48 overflow-y-auto text-xs text-slate-600">
                    {sites.map((site) => (
                      <li key={site.siteUrl} className="truncate">
                        {site.siteUrl.replace(/^sc-domain:/, "")}
                      </li>
                    ))}
                    {sites.length === 0 ? <li>Bu hesabın eriştiği site yok.</li> : null}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">Liste alınamadı. Search Console API etkin mi? Değilse bağlantıyı yenileyin.</p>
                )}
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Analytics mülkleri{properties ? ` (${properties.length})` : ""}</h3>
                {properties ? (
                  <ul className="mt-1 max-h-48 overflow-y-auto text-xs text-slate-600">
                    {properties.map((property) => (
                      <li key={property.id} className="truncate">
                        {property.name}
                        {property.account ? <span className="text-slate-400"> · {property.account}</span> : null}
                      </li>
                    ))}
                    {properties.length === 0 ? <li>Bu hesabın eriştiği mülk yok.</li> : null}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-amber-800">Liste alınamadı. Google Analytics Admin API etkin mi? Değilse bağlantıyı yenileyin.</p>
                )}
              </div>
            </div>
          ) : null}
        </section>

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
