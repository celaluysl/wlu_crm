import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { SummaryStrip } from "@/components/ui/summary";
import { ServiceHeader } from "@/features/clients/service-header";
import { getServiceHeader } from "@/features/clients/service-work";
import { addBacklink, updateBacklink } from "@/features/seo/actions";
import { BACKLINK_STATUS, listBacklinks } from "@/features/seo/queries";
import { requireUser } from "@/lib/auth/current-user";
import { formatDate, today } from "@/lib/format";
import { isUuid } from "@/lib/forms";

export const metadata: Metadata = { title: "Backlinkler" };

function href(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default async function BacklinksPage({ params }: { params: Promise<{ id: string; serviceId: string }> }) {
  await requireUser();
  const { id: clientId, serviceId } = await params;
  if (!isUuid(clientId) || !isUuid(serviceId)) notFound();
  const [header, backlinks] = await Promise.all([getServiceHeader(serviceId), listBacklinks(serviceId)]);
  if (!header || header.clientId !== clientId) notFound();
  const day = today();
  const month = day.slice(0, 7);
  const count = (status: string) => backlinks.filter((b) => b.status === status).length;
  const ids = (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="client_service_id" value={serviceId} />
    </>
  );

  return (
    <>
      <ServiceHeader service={header} active="backlink" />
      <SummaryStrip
        items={[
          { label: "Yayında", value: String(count("live")), tone: "good" },
          { label: "Bu ay eklenen", value: String(backlinks.filter((b) => b.placed_on?.slice(0, 7) === month).length) },
          { label: "Planlanan", value: String(count("planned")) },
          { label: "Kaybolan", value: String(count("lost")), tone: count("lost") > 0 ? "bad" : undefined },
        ]}
      />
      <div className="flex flex-col gap-6">
        <Card title={`Backlinkler (${backlinks.length})`}>
          {backlinks.length === 0 ? <Empty>Kayıtlı backlink yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {backlinks.map((link) => {
              const status = BACKLINK_STATUS[link.status] ?? BACKLINK_STATUS.live;
              return (
                <li key={link.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <a href={href(link.source_url)} target="_blank" rel="noreferrer noopener nofollow" className="font-medium break-all text-slate-900 underline underline-offset-4">
                      {link.source_url}
                    </a>{" "}
                    <Badge className={status.className}>{status.label}</Badge>
                    <p className="text-xs break-all text-slate-500">
                      {[link.anchor ? `“${link.anchor}”` : null, link.target_url ? `→ ${link.target_url}` : null, link.placed_on ? formatDate(link.placed_on) : null, link.notes]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["live", "lost", "archive"] as const)
                      .filter((intent) => intent !== link.status)
                      .map((intent) => (
                        <ActionForm key={intent} action={updateBacklink}>
                          {ids}
                          <input type="hidden" name="id" value={link.id} />
                          <input type="hidden" name="intent" value={intent} />
                          <SubmitButton variant="ghost" size="sm">
                            {intent === "live" ? "Yayında" : intent === "lost" ? "Kayboldu" : "Kaldır"}
                          </SubmitButton>
                        </ActionForm>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <details className="mt-3 border-t border-slate-200 pt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-900">Backlink ekle</summary>
            <ActionForm action={addBacklink} className="mt-3 flex flex-col gap-3">
              {ids}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field id="source_url" label="Bağlantının bulunduğu sayfa" placeholder="https://" required />
                <Field id="target_url" label="Gittiği sayfa" placeholder="https://" />
                <Field id="anchor" label="Bağlantı metni" />
                <SelectField
                  id="status"
                  label="Durum"
                  options={Object.entries(BACKLINK_STATUS).map(([value, s]) => ({ value, label: s.label }))}
                  defaultValue="live"
                />
                <Field id="placed_on" label="Tarih" type="date" defaultValue={day} />
                <Field id="backlink_notes" name="notes" label="Not" />
              </div>
              <div>
                <SubmitButton>Ekle</SubmitButton>
              </div>
            </ActionForm>
          </details>
        </Card>
      </div>
    </>
  );
}
