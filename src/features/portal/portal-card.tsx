import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { can, type CurrentUser } from "@/lib/auth/current-user";
import { formatDate, formatDateTime } from "@/lib/format";
import { PORTAL_PASSWORD_MIN } from "@/lib/portal-auth";
import { createClient } from "@/lib/supabase/server";
import { createPortalAccount, updatePortalAccount } from "./actions";

// Müşterinin portal hesapları: kim, son ne zaman girdi, para bilgisini görüyor mu.
export async function PortalCard({ user, clientId }: { user: CurrentUser; clientId: string }) {
  if (!can(user, "portal.manage")) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portal_accounts")
    .select("id, username, full_name, show_finance, is_active, locked_until, last_login_at, created_at")
    .eq("client_id", clientId)
    .order("created_at");
  if (error) throw new Error(error.message);
  const nowIso = new Date().toISOString();
  const serverReady = Boolean(process.env.SUPABASE_SECRET_KEY);
  const hint = `En az ${PORTAL_PASSWORD_MIN} karakter.`;

  return (
    <Card title={`Müşteri portalı (${data.filter((a) => a.is_active).length} hesap)`}>
      <p className="mb-3 text-xs text-slate-500">
        Müşteri <span className="font-medium text-slate-700">/portal/giris</span> adresinden kullanıcı adı ve şifresiyle girer; süren
        hizmetlerini ve gönderilmiş raporlarını görür. Hesabı yalnızca ekip açar. İşaretlenirse faturalı alacaklarının durumunu da
        görür; faturasız kayıtlar portalda hiçbir zaman görünmez.
      </p>
      {!serverReady ? (
        <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Sunucuda SUPABASE_SECRET_KEY tanımlı değil; portala giriş yapılamaz.
        </p>
      ) : null}
      {data.length === 0 ? <Empty>Açılmış hesap yok.</Empty> : null}
      <ul className="divide-y divide-slate-200 text-sm">
        {data.map((account) => {
          const locked = Boolean(account.locked_until && account.locked_until > nowIso);
          const ids = (
            <>
              <input type="hidden" name="id" value={account.id} />
              <input type="hidden" name="client_id" value={clientId} />
            </>
          );
          return (
            <li key={account.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">
                    {account.username}
                    {account.full_name ? <span className="font-normal text-slate-600"> · {account.full_name}</span> : null}{" "}
                    {account.is_active ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Açık</Badge>
                    ) : (
                      <Badge>Kapalı</Badge>
                    )}
                    {locked ? <Badge className="ml-1 bg-amber-100 text-amber-800">Kilitli</Badge> : null}
                    {account.show_finance ? <Badge className="ml-1 bg-sky-100 text-sky-800">Para görünür</Badge> : null}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDate(account.created_at)} açıldı ·{" "}
                    {account.last_login_at ? `son giriş ${formatDateTime(account.last_login_at)}` : "hiç giriş yapmadı"}
                    {locked ? " · hatalı denemeler yüzünden 15 dakika kilitli; şifre yenilenince açılır" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      intent: account.show_finance ? "finance_off" : "finance_on",
                      label: account.show_finance ? "Parayı gizle" : "Parayı göster",
                    },
                    { intent: account.is_active ? "deactivate" : "activate", label: account.is_active ? "Hesabı kapat" : "Hesabı aç" },
                  ].map((button) => (
                    <ActionForm key={button.intent} action={updatePortalAccount}>
                      {ids}
                      <input type="hidden" name="intent" value={button.intent} />
                      <SubmitButton variant={button.intent === "deactivate" ? "secondary" : "ghost"} size="sm">
                        {button.label}
                      </SubmitButton>
                    </ActionForm>
                  ))}
                </div>
              </div>
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-900">Şifreyi yenile</summary>
                <ActionForm action={updatePortalAccount} className="mt-2 flex flex-wrap items-end gap-2">
                  {ids}
                  <input type="hidden" name="intent" value="password" />
                  <Field
                    id={`password-${account.id}`}
                    name="password"
                    label="Yeni şifre"
                    type="password"
                    autoComplete="new-password"
                    minLength={PORTAL_PASSWORD_MIN}
                    hint={hint}
                    required
                  />
                  <SubmitButton variant="secondary" size="sm" className="mb-6">
                    Yenile
                  </SubmitButton>
                </ActionForm>
              </details>
            </li>
          );
        })}
      </ul>
      <details className="mt-3 border-t border-slate-200 pt-3">
        <summary className="cursor-pointer text-sm font-medium text-slate-900">Yeni hesap</summary>
        <ActionForm action={createPortalAccount} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="client_id" value={clientId} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field
              id="portal-username"
              name="username"
              label="Kullanıcı adı"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              hint="Küçük harf, rakam, nokta, tire."
              required
            />
            <Field id="portal-full-name" name="full_name" label="Kişinin adı" autoComplete="off" />
            <Field
              id="portal-password"
              name="password"
              label="Şifre"
              type="password"
              autoComplete="new-password"
              minLength={PORTAL_PASSWORD_MIN}
              hint={hint}
              required
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input type="checkbox" name="show_finance" className="size-4" />
            Fatura ve ödeme durumunu da görsün
          </label>
          <div>
            <SubmitButton size="sm">Hesap aç</SubmitButton>
          </div>
        </ActionForm>
      </details>
    </Card>
  );
}
