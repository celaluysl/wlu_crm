import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { can, type CurrentUser } from "@/lib/auth/current-user";
import { formatDate, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { updatePortalLink } from "./actions";
import { CreatePortalLink } from "./create-link";

// Müşteriye verilen portal bağlantıları: kim için, ne zamana kadar, kaç kez açıldı.
export async function PortalCard({ user, clientId }: { user: CurrentUser; clientId: string }) {
  if (!can(user, "portal.manage")) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portal_links")
    .select("id, label, show_finance, expires_at, revoked_at, created_at, portal_visits(created_at)")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  const nowIso = new Date().toISOString();
  const links = data.map((link) => ({
    ...link,
    live: !link.revoked_at && link.expires_at > nowIso,
    visits: link.portal_visits.length,
    lastVisit: link.portal_visits.map((v) => v.created_at).sort().at(-1) ?? null,
  }));
  const serverReady = Boolean(process.env.SUPABASE_SECRET_KEY);

  return (
    <Card title={`Müşteri portalı (${links.filter((l) => l.live).length} açık bağlantı)`}>
      <p className="mb-3 text-xs text-slate-500">
        Müşteri, verilen bağlantıyla giriş yapmadan kendi sayfasını açar: süren hizmetleri ve gönderilmiş raporları görür. İşaretlenirse
        faturalı alacaklarının durumunu da görür; faturasız kayıtlar portalda hiçbir zaman görünmez.
      </p>
      {!serverReady ? (
        <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Sunucuda SUPABASE_SECRET_KEY tanımlı değil; portal sayfası açılmaz.
        </p>
      ) : null}
      {links.length === 0 ? <Empty>Açılmış bağlantı yok.</Empty> : null}
      <ul className="divide-y divide-slate-200 text-sm">
        {links.map((link) => (
          <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p className="font-medium text-slate-900">
                {link.label ?? "Adsız bağlantı"}{" "}
                {link.revoked_at ? (
                  <Badge>Kapatıldı</Badge>
                ) : link.live ? (
                  <Badge className="bg-emerald-100 text-emerald-800">Açık</Badge>
                ) : (
                  <Badge className="bg-amber-100 text-amber-800">Süresi doldu</Badge>
                )}
                {link.show_finance ? <Badge className="ml-1 bg-sky-100 text-sky-800">Para görünür</Badge> : null}
              </p>
              <p className="text-xs text-slate-500">
                {formatDate(link.created_at)} açıldı · {formatDate(link.expires_at)} tarihine kadar ·{" "}
                {link.visits === 0 ? "hiç açılmadı" : `${link.visits} ziyaret, son ${formatDateTime(link.lastVisit)}`}
              </p>
            </div>
            {!link.revoked_at ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { intent: link.show_finance ? "finance_off" : "finance_on", label: link.show_finance ? "Parayı gizle" : "Parayı göster" },
                  { intent: "extend", label: "90 gün uzat" },
                  { intent: "revoke", label: "Kapat" },
                ].map((button) => (
                  <ActionForm key={button.intent} action={updatePortalLink}>
                    <input type="hidden" name="id" value={link.id} />
                    <input type="hidden" name="client_id" value={clientId} />
                    <input type="hidden" name="intent" value={button.intent} />
                    <SubmitButton variant={button.intent === "revoke" ? "secondary" : "ghost"} size="sm">
                      {button.label}
                    </SubmitButton>
                  </ActionForm>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <details className="mt-3 border-t border-slate-200 pt-3">
        <summary className="cursor-pointer text-sm font-medium text-slate-900">Yeni bağlantı</summary>
        <div className="mt-3">
          <CreatePortalLink clientId={clientId} />
        </div>
      </details>
    </Card>
  );
}
