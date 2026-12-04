import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { can, type CurrentUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";
import { vaultEnabled } from "@/lib/vault";
import { addCredential, updateCredential } from "./actions";
import { CREDENTIAL_KINDS, listCredentials, listCredentialViews } from "./queries";
import { RevealSecret } from "./reveal";

// Müşterinin panel ve hesap şifreleri. İzni olmayan kartı hiç görmez.
export async function VaultCard({ user, clientId }: { user: CurrentUser; clientId: string }) {
  if (!can(user, "credentials.view")) return null;
  const canManage = can(user, "credentials.manage");
  const [items, views] = await Promise.all([listCredentials(clientId), canManage ? listCredentialViews(clientId) : Promise.resolve([])]);
  const enabled = vaultEnabled();
  const kindLabel = (kind: string) => CREDENTIAL_KINDS.find((k) => k.value === kind)?.label ?? kind;
  const input = "h-8 rounded border border-slate-300 px-2 text-xs";

  return (
    <Card title={`Şifre kasası (${items.length})`}>
      {!enabled ? (
        <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Kasa anahtarı tanımlı değil. Sunucuda CREDENTIALS_KEY tanımlanana kadar şifre eklenemez ve açılamaz.
        </p>
      ) : null}
      {items.length === 0 ? <Empty>Kayıtlı şifre yok.</Empty> : null}
      <ul className="divide-y divide-slate-200 text-sm">
        {items.map((item) => (
          <li key={item.id} className="py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  {item.title} <span className="font-normal text-slate-500">· {kindLabel(item.kind)}</span>
                </p>
                <p className="text-xs break-all text-slate-600">
                  {item.url ? (
                    <a href={/^https?:\/\//i.test(item.url) ? item.url : `https://${item.url}`} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">
                      {item.url}
                    </a>
                  ) : null}
                  {item.url && item.username ? " · " : ""}
                  {item.username ? <span className="font-mono">{item.username}</span> : null}
                </p>
                {item.notes ? <p className="text-xs text-slate-500">{item.notes}</p> : null}
              </div>
              <RevealSecret id={item.id} clientId={clientId} />
            </div>
            {canManage ? (
              <details className="mt-1 text-xs">
                <summary className="cursor-pointer text-slate-500 hover:text-slate-900">Düzelt</summary>
                <ActionForm action={updateCredential} className="mt-1 flex flex-wrap items-center gap-1.5">
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="client_id" value={clientId} />
                  <input name="title" required defaultValue={item.title} aria-label="Başlık" className={`${input} w-36`} />
                  <input name="url" defaultValue={item.url ?? ""} placeholder="Adres" aria-label="Adres" className={`${input} w-44`} />
                  <input name="username" defaultValue={item.username ?? ""} placeholder="Kullanıcı adı" aria-label="Kullanıcı adı" autoComplete="off" className={`${input} w-36`} />
                  <input name="secret" type="password" placeholder="Yeni şifre (değişmeyecekse boş)" aria-label="Yeni şifre" autoComplete="new-password" className={`${input} w-52`} />
                  <input name="notes" defaultValue={item.notes ?? ""} placeholder="Not" aria-label="Not" className={`${input} w-40`} />
                  <SubmitButton variant="secondary" size="sm">
                    Kaydet
                  </SubmitButton>
                </ActionForm>
                <ActionForm action={updateCredential} className="mt-1">
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="client_id" value={clientId} />
                  <input type="hidden" name="intent" value="archive" />
                  <SubmitButton variant="ghost" size="sm">
                    Kaldır
                  </SubmitButton>
                </ActionForm>
              </details>
            ) : null}
          </li>
        ))}
      </ul>

      {canManage && enabled ? (
        <details className="mt-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-900">Şifre ekle</summary>
          <ActionForm action={addCredential} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="client_id" value={clientId} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field id="credential_title" name="title" label="Başlık" placeholder="WordPress yönetim paneli" required />
              <SelectField id="credential_kind" name="kind" label="Tür" options={CREDENTIAL_KINDS} defaultValue="site" />
              <Field id="credential_url" name="url" label="Adres" />
              <Field id="credential_username" name="username" label="Kullanıcı adı" autoComplete="off" />
              <Field id="credential_secret" name="secret" label="Şifre" type="password" autoComplete="new-password" required />
              <Field id="credential_notes" name="notes" label="Not" />
            </div>
            <p className="text-xs text-slate-500">Şifre veritabanına şifrelenmiş olarak yazılır. “Göster”e her basış kim ve ne zaman bilgisiyle kaydedilir.</p>
            <div>
              <SubmitButton>Kasaya ekle</SubmitButton>
            </div>
          </ActionForm>
        </details>
      ) : null}

      {canManage && views.length > 0 ? (
        <details className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-600">
          <summary className="cursor-pointer text-sm font-medium text-slate-900">Son bakışlar</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {views.map((view) => (
              <li key={view.id}>
                {formatDateTime(view.at)} · {view.who} · {view.title}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}
