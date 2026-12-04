import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SummaryStrip } from "@/components/ui/summary";
import { ActionForm } from "@/components/ui/action-form";
import { Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { listActiveProfiles } from "@/features/clients/queries";
import { createLead, moveLead } from "@/features/sales/actions";
import { LEAD_IDLE_DAYS, listLeads, listOffers } from "@/features/sales/queries";
import { listItems } from "@/features/settings/queries";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Satış" };

export default async function LeadsPage() {
  const user = await requireUser();
  if (!can(user, "sales.view")) {
    return (
      <>
        <PageHeader title="Satış" />
        <Empty>Bu bölümü görmek için satış izni gerekir.</Empty>
      </>
    );
  }
  const canManage = can(user, "sales.manage");
  const [leads, offers, stages, sources, owners] = await Promise.all([
    listLeads(),
    listOffers(),
    listItems("lead_stages"),
    listItems("client_sources"),
    canManage ? listActiveProfiles() : Promise.resolve([]),
  ]);
  const stageOptions = stages.map((s) => ({ value: s.id, label: s.name }));
  // Uyarılar yalnızca süren (kazanılmamış, kaybedilmemiş) aşamalardaki leadler içindir.
  const openStageIds = new Set(stages.filter((s) => s.outcome === "open").map((s) => s.id));
  const idle = leads
    .filter((l) => openStageIds.has(l.stageId) && l.idleDays >= LEAD_IDLE_DAYS)
    .sort((a, b) => b.idleDays - a.idleDays);
  const waitingOffers = offers.filter((o) => o.warning);

  return (
    <>
      <PageHeader title="Satış" description={`${leads.length} lead`} />
      <SummaryStrip
        items={[
          { label: "Açık lead", value: String(leads.length) },
          {
            label: "Sorumlusu olmayan",
            value: String(leads.filter((l) => !l.owner).length),
            tone: leads.some((l) => !l.owner) ? "warn" : undefined,
          },
          {
            label: "İletişim bilgisi olmayan",
            value: String(leads.filter((l) => !l.contact).length),
            tone: leads.some((l) => !l.contact) ? "warn" : undefined,
          },
          {
            label: `${LEAD_IDLE_DAYS}+ gündür dokunulmayan`,
            value: String(idle.length),
            tone: idle.length > 0 ? "bad" : undefined,
          },
        ]}
      />

      {idle.length > 0 || waitingOffers.length > 0 ? (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
          <h2 className="font-semibold text-amber-900">İlgi bekleyenler</h2>
          <ul className="mt-2 flex flex-col gap-1 text-amber-900">
            {idle.slice(0, 8).map((lead) => (
              <li key={lead.id}>
                <Link href={`/satis/${lead.id}`} className="font-medium underline underline-offset-4">
                  {lead.name}
                </Link>{" "}
                · {lead.idleDays} gündür dokunulmadı{lead.owner ? ` · ${lead.owner}` : " · sorumlusu yok"}
              </li>
            ))}
            {idle.length > 8 ? <li>… ve {idle.length - 8} lead daha</li> : null}
            {waitingOffers.slice(0, 8).map((offer) => (
              <li key={offer.id}>
                <Link href={`/teklifler/${offer.id}`} className="font-medium underline underline-offset-4">
                  Teklif {offer.number}
                </Link>{" "}
                · {offer.party} · {offer.warning}
              </li>
            ))}
            {waitingOffers.length > 8 ? <li>… ve {waitingOffers.length - 8} teklif daha</li> : null}
          </ul>
        </div>
      ) : null}

      {canManage ? (
        <details id="yeni" className="mb-6 scroll-mt-4 rounded-lg border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-900">Yeni lead</summary>
          <ActionForm action={createLead} className="mt-3 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field id="name" label="Firma / lead adı" required />
              <Field id="contact_name" label="İlgili kişi" />
              <Field id="phone" label="Telefon" />
              <Field id="email" label="E-posta" type="email" />
              <SelectField
                id="source_id"
                label="Kaynak"
                options={sources.map((s) => ({ value: s.id, label: s.name }))}
                placeholder="Seçilmedi"
              />
              <SelectField id="owner_id" label="Sorumlu" options={owners} placeholder="Seçilmedi" defaultValue={user.id} />
              <div className="sm:col-span-2">
                <Field id="notes" label="Not" />
              </div>
            </div>
            <div>
              <SubmitButton>Lead ekle</SubmitButton>
            </div>
          </ActionForm>
        </details>
      ) : null}

      <div className="flex gap-4 overflow-x-auto pb-2">
        {stages.map((stage) => {
          const inStage = leads.filter((lead) => lead.stageId === stage.id);
          return (
            <section key={stage.id} aria-label={stage.name} className="w-64 shrink-0 rounded-lg bg-slate-100 p-3">
              <h2 className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-900">
                {stage.name}
                <span className="text-xs font-normal text-slate-500">{inStage.length}</span>
              </h2>
              <ul className="flex flex-col gap-2">
                {inStage.map((lead) => (
                  <li key={lead.id} className="rounded-md border border-slate-200 bg-white p-2.5 text-sm">
                    <Link href={`/satis/${lead.id}`} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                      {lead.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {[lead.contactName, lead.contact, lead.owner].filter(Boolean).join(" · ") || "—"}
                    </p>
                    {stage.outcome === "open" && lead.idleDays >= LEAD_IDLE_DAYS ? (
                      <p className="mt-1 text-xs font-medium text-rose-700">{lead.idleDays} gündür dokunulmadı</p>
                    ) : null}
                    {canManage ? (
                      <ActionForm action={moveLead} className="mt-2 flex items-center gap-1.5">
                        <input type="hidden" name="id" value={lead.id} />
                        <select
                          name="stage_id"
                          defaultValue={lead.stageId}
                          aria-label={`${lead.name} aşaması`}
                          className="h-8 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-xs"
                        >
                          {stageOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <SubmitButton variant="secondary" size="sm">
                          Taşı
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {stages.length === 0 ? <Empty>Ayarlardan lead aşaması ekleyin.</Empty> : null}
    </>
  );
}
