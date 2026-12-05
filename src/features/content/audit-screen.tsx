import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { getClient } from "@/features/clients/queries";
import { ServiceHeader } from "@/features/clients/service-header";
import { getServiceHeader } from "@/features/clients/service-work";
import { archiveSiteAudit, runSiteAudit } from "@/features/content/actions";
import { requireUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/forms";
import type { AuditIssue, AuditPage } from "@/lib/site-audit";
import { createClient } from "@/lib/supabase/server";


const SEVERITY = {
  high: { label: "Önemli", className: "bg-rose-100 text-rose-800" },
  medium: { label: "Orta", className: "bg-amber-100 text-amber-800" },
  low: { label: "Küçük", className: "bg-slate-200 text-slate-700" },
};

function scoreClass(score: number | null) {
  if (score === null) return "text-slate-500";
  return score >= 80 ? "text-emerald-700" : score >= 60 ? "text-amber-700" : "text-rose-700";
}

// Site denetimi ekranı. Müşteri sayfasından da, hizmetin "Site denetimi" sekmesinden de açılır;
// denetimler müşteriye aittir, iki yerde de aynı liste görünür.
export async function AuditScreen({ clientId: id, serviceId }: { clientId: string; serviceId?: string }) {
  await requireUser();
  if (!isUuid(id) || (serviceId !== undefined && !isUuid(serviceId))) notFound();
  const supabase = await createClient();
  const [client, header, auditRows] = await Promise.all([
    getClient(id),
    serviceId ? getServiceHeader(serviceId) : Promise.resolve(null),
    supabase
      .from("site_audits")
      .select("id, url, pages_checked, score, issues, pages, created_at, creator:profiles!site_audits_created_by_fkey(full_name, email)")
      .eq("client_id", id)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (!client || (serviceId && (!header || header.clientId !== id))) notFound();
  if (auditRows.error) throw new Error(auditRows.error.message);
  const audits = auditRows.data.map((row) => ({
    ...row,
    issues: (row.issues ?? []) as unknown as AuditIssue[],
    pages: (row.pages ?? []) as unknown as AuditPage[],
  }));

  return (
    <>
      {header ? (
        <>
          <ServiceHeader service={header} active="denetim" />
          <p className="mb-4 text-sm text-slate-600">Verilen adresten başlayıp sitenin en çok 15 sayfasını okur; başlık, açıklama, H1, canonical, noindex, görsel alt metni, robots.txt, site haritası ve yanıt süresine bakar.</p>
        </>
      ) : (
        <>
          <p className="mb-2 text-sm">
            <Link href={`/musteriler/${id}`} className="text-slate-600 underline-offset-4 hover:underline">
              ← {client.name}
            </Link>
          </p>
          <PageHeader
            title="Site denetimi"
            description="Verilen adresten başlayıp sitenin en çok 15 sayfasını okur; başlık, açıklama, H1, canonical, noindex, görsel alt metni, robots.txt, site haritası ve yanıt süresine bakar."
          />
        </>
      )}
      <div className="flex flex-col gap-6">
        <Card title="Yeni denetim">
          <ActionForm action={runSiteAudit} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="client_id" value={id} />
            {serviceId ? <input type="hidden" name="client_service_id" value={serviceId} /> : null}
            <div className="min-w-64 flex-1 sm:max-w-md">
              <Field id="url" label="Site adresi" placeholder="https://ornek.com" required />
            </div>
            <SubmitButton className="mb-0.5">Denetle</SubmitButton>
          </ActionForm>
          <p className="mt-2 text-xs text-slate-500">Denetim bir dakikaya kadar sürebilir. Yalnızca herkese açık sayfalar okunur; giriş gerektiren sayfalara girilmez.</p>
        </Card>

        {audits.length === 0 ? <Empty>Henüz denetim yapılmadı.</Empty> : null}
        {audits.map((audit, index) => (
          <Card
            key={audit.id}
            title={`${formatDateTime(audit.created_at)} · ${audit.url}`}
            aside={<span className={`text-xl font-semibold tabular-nums ${scoreClass(audit.score)}`}>{audit.score ?? "—"}/100</span>}
          >
            <p className="mb-3 text-xs text-slate-500">
              {audit.pages_checked} sayfa · {audit.issues.length} sorun türü · {audit.creator?.full_name || audit.creator?.email || "—"}
            </p>
            {audit.issues.length === 0 ? <Empty>Sorun bulunmadı.</Empty> : null}
            <ul className="divide-y divide-slate-200 text-sm">
              {audit.issues.map((issue) => (
                <li key={issue.code} className="py-2">
                  <details open={index === 0 && issue.severity === "high"}>
                    <summary className="cursor-pointer">
                      <Badge className={SEVERITY[issue.severity]?.className}>{SEVERITY[issue.severity]?.label ?? issue.severity}</Badge>{" "}
                      <span className="font-medium text-slate-900">{issue.title}</span>{" "}
                      <span className="text-slate-500">· {issue.pages.length} sayfa</span>
                    </summary>
                    <ul className="mt-1 ml-4 list-disc text-xs break-all text-slate-600">
                      {issue.pages.map((page) => (
                        <li key={page}>{page}</li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
            <details className="mt-3 border-t border-slate-200 pt-3 text-xs">
              <summary className="cursor-pointer text-sm font-medium text-slate-900">Okunan sayfalar ({audit.pages.length})</summary>
              <ul className="mt-2 flex flex-col gap-1 text-slate-600">
                {audit.pages.map((page) => (
                  <li key={page.url} className="break-all">
                    <span className={page.status >= 400 ? "font-medium text-rose-700" : ""}>{page.status}</span> · {(page.ms / 1000).toFixed(1).replace(".", ",")} sn ·{" "}
                    {page.url}
                    {page.title ? <span className="text-slate-400"> · {page.title}</span> : null}
                  </li>
                ))}
              </ul>
            </details>
            <ActionForm action={archiveSiteAudit} className="mt-2">
              <input type="hidden" name="id" value={audit.id} />
              <input type="hidden" name="client_id" value={id} />
              <SubmitButton variant="ghost" size="sm">
                Denetimi kaldır
              </SubmitButton>
            </ActionForm>
          </Card>
        ))}
      </div>
    </>
  );
}
