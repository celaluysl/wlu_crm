import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/textarea-field";
import { listActiveProfiles, listCatalog } from "@/features/clients/queries";
import {
  addActivity,
  addLeadService,
  archiveActivity,
  createOffer,
  removeLeadService,
  updateLead,
} from "@/features/sales/actions";
import { getLead, listClientOptions } from "@/features/sales/queries";
import { ACTIVITY_KINDS } from "@/features/sales/totals";
import { listItems } from "@/features/settings/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id) || !can(user, "sales.view")) notFound();
  const detail = await getLead(id);
  if (!detail) notFound();
  const { lead, activities, services, offers } = detail;
  const canManage = can(user, "sales.manage");

  const [stages, sources, owners, catalog, clients] = await Promise.all([
    listItems("lead_stages"),
    listItems("client_sources"),
    canManage ? listActiveProfiles() : Promise.resolve([]),
    canManage ? listCatalog() : Promise.resolve([]),
    canManage ? listClientOptions() : Promise.resolve([]),
  ]);
  const stage = stages.find((s) => s.id === lead.stage_id);

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/satis" className="text-slate-600 underline-offset-4 hover:underline">
          ← Satış
        </Link>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <PageHeader title={lead.name} description={lead.contact_name ?? undefined} />
        {stage ? <Badge className="mt-1.5 bg-slate-200 text-slate-700">{stage.name}</Badge> : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Görüşme kayıtları">
          {canManage ? (
            <ActionForm action={addActivity} className="mb-4 flex flex-col gap-3">
              <input type="hidden" name="lead_id" value={id} />
              <TextAreaField id="body" label="Yeni kayıt" required />
              <div className="flex items-end gap-2">
                <SelectField id="kind" label="Tür" options={ACTIVITY_KINDS} defaultValue="note" />
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </div>
            </ActionForm>
          ) : null}
          {activities.length === 0 ? <Empty>Henüz kayıt yok.</Empty> : null}
          <ul className="divide-y divide-slate-200">
            {activities.map((activity) => (
              <li key={activity.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="whitespace-pre-wrap text-slate-900">{activity.body}</p>
                  <p className="text-xs text-slate-500">
                    {ACTIVITY_KINDS.find((k) => k.value === activity.kind)?.label} · {formatDateTime(activity.occurred_at)}
                    {activity.author?.full_name ? ` · ${activity.author.full_name}` : ""}
                  </p>
                </div>
                {canManage ? (
                  <ActionForm action={archiveActivity}>
                    <input type="hidden" name="id" value={activity.id} />
                    <input type="hidden" name="lead_id" value={id} />
                    <SubmitButton variant="ghost" size="sm">
                      Kaldır
                    </SubmitButton>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-col gap-6">
          <Card title={`Teklifler (${offers.length})`}>
            {offers.length === 0 ? <Empty>Bu lead için teklif hazırlanmamış.</Empty> : null}
            <ul className="flex flex-col gap-1 text-sm">
              {offers.map((offer) => (
                <li key={offer.id}>
                  <Link href={`/teklifler/${offer.id}`} className="underline-offset-4 hover:underline">
                    <span className="tabular-nums text-slate-500">{offer.number}</span> {offer.title}
                  </Link>
                </li>
              ))}
            </ul>
            {canManage ? (
              <ActionForm action={createOffer} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
                <input type="hidden" name="lead_id" value={id} />
                {lead.client_id ? <input type="hidden" name="client_id" value={lead.client_id} /> : null}
                <Field id="title" label="Yeni teklif başlığı" defaultValue={`${lead.name} teklifi`} required />
                <SubmitButton size="sm" className="mb-1">
                  Teklif hazırla
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>

          <Card title="İlgilendiği hizmetler">
            {services.length === 0 ? <Empty>Hizmet işaretlenmemiş.</Empty> : null}
            <ul className="flex flex-wrap gap-2">
              {services.map((service) => (
                <li key={service.id}>
                  {canManage ? (
                    <ActionForm action={removeLeadService}>
                      <input type="hidden" name="id" value={service.id} />
                      <input type="hidden" name="lead_id" value={id} />
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 py-0.5 pr-1 pl-2.5 text-sm">
                        {service.name}
                        <button
                          type="submit"
                          aria-label={`${service.name} hizmetini çıkar`}
                          className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                        >
                          ×
                        </button>
                      </span>
                    </ActionForm>
                  ) : (
                    <span className="inline-flex rounded-full border border-slate-300 px-2.5 py-0.5 text-sm">{service.name}</span>
                  )}
                </li>
              ))}
            </ul>
            {canManage ? (
              <ActionForm action={addLeadService} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
                <input type="hidden" name="lead_id" value={id} />
                <SelectField
                  id="service_id"
                  label="Hizmet ekle"
                  options={catalog
                    .filter((c) => !services.some((s) => s.serviceId === c.id))
                    .map((c) => ({ value: c.id, label: c.name }))}
                  placeholder="Seçin"
                  required
                />
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        </div>

        <div className="xl:col-span-2">
          <Card title="Lead bilgisi">
            {canManage ? (
              <ActionForm action={updateLead} className="flex flex-col gap-3">
                <input type="hidden" name="id" value={id} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field id="name" label="Firma / lead adı" defaultValue={lead.name} required />
                  <Field id="contact_name" label="İlgili kişi" defaultValue={lead.contact_name ?? ""} />
                  <Field id="phone" label="Telefon" defaultValue={lead.phone ?? ""} />
                  <Field id="email" label="E-posta" type="email" defaultValue={lead.email ?? ""} />
                  <SelectField
                    id="stage_id"
                    label="Aşama"
                    options={stages.map((s) => ({ value: s.id, label: s.name }))}
                    defaultValue={lead.stage_id}
                  />
                  <SelectField
                    id="source_id"
                    label="Kaynak"
                    options={sources.map((s) => ({ value: s.id, label: s.name }))}
                    placeholder="Seçilmedi"
                    defaultValue={lead.source_id ?? ""}
                  />
                  <SelectField id="owner_id" label="Sorumlu" options={owners} placeholder="Seçilmedi" defaultValue={lead.owner_id ?? ""} />
                  <SelectField
                    id="client_id"
                    label="Mevcut müşteri"
                    options={clients}
                    placeholder="Yeni müşteri adayı"
                    defaultValue={lead.client_id ?? ""}
                  />
                </div>
                <TextAreaField id="notes" label="Not" defaultValue={lead.notes ?? ""} />
                <div className="flex gap-2">
                  <SubmitButton variant="secondary">Kaydet</SubmitButton>
                  <Button type="submit" name="intent" value="archive" variant="ghost">
                    Lead&apos;i arşivle
                  </Button>
                </div>
              </ActionForm>
            ) : (
              <p className="whitespace-pre-wrap text-sm text-slate-700">
                {[lead.phone, lead.email, lead.notes].filter(Boolean).join("\n") || "Bilgi yok."}
              </p>
            )}
            {lead.clients ? (
              <p className="mt-3 text-sm">
                Müşteri kaydı:{" "}
                <Link href={`/musteriler/${lead.clients.id}`} className="underline">
                  {lead.clients.name}
                </Link>
              </p>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}
