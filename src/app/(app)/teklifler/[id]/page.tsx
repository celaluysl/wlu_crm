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
  addOfferItem,
  createProforma,
  newRevision,
  removeOfferItem,
  updateOffer,
  updateRevision,
  winOffer,
} from "@/features/sales/actions";
import { ItemsTable } from "@/features/sales/items-table";
import { getOffer } from "@/features/sales/queries";
import { OFFER_STATUS } from "@/features/sales/totals";
import { BILLING_PERIODS } from "@/features/settings/lists";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import { formatDate, formatDateTime, formatPercent, periodLabel, today } from "@/lib/format";

export const metadata: Metadata = { title: "Teklif" };

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id) || !can(user, "sales.view")) notFound();
  const detail = await getOffer(id);
  if (!detail) notFound();
  const { offer, revisions, proformas } = detail;
  const closed = detail.status === "won" || detail.status === "lost";
  const canManage = can(user, "sales.manage");
  const canEdit = canManage && !closed;
  const [catalog, owners] = await Promise.all([
    canEdit ? listCatalog() : Promise.resolve([]),
    canManage ? listActiveProfiles() : Promise.resolve([]),
  ]);
  const status = OFFER_STATUS[detail.status] ?? OFFER_STATUS.draft;
  const latest = revisions[0];
  const clientVat = offer.clients?.default_vat_rate ?? null;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/teklifler" className="text-slate-600 underline-offset-4 hover:underline">
          ← Teklifler
        </Link>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <PageHeader
          title={`${offer.number} · ${offer.title}`}
          description={offer.clients?.name ?? offer.leads?.name ?? undefined}
        />
        <Badge className={`mt-1.5 ${status.className}`}>{status.label}</Badge>
      </div>
      {offer.lost_reason ? <p className="mb-4 text-sm text-slate-600">Kayıp nedeni: {offer.lost_reason}</p> : null}
      {offer.won_at && offer.clients ? (
        <p className="mb-4 text-sm">
          Müşteriye çevrildi:{" "}
          <Link href={`/musteriler/${offer.clients.id}`} className="underline">
            {offer.clients.name}
          </Link>
        </p>
      ) : null}

      <div className="flex flex-col gap-6">
        {revisions.map((revision) => {
          const draft = !revision.sent_at;
          const editable = canEdit && draft;
          const isLatest = revision.id === latest.id;
          const ids = (
            <>
              <input type="hidden" name="offer_id" value={id} />
              <input type="hidden" name="revision_id" value={revision.id} />
            </>
          );
          return (
            <Card
              key={revision.id}
              title={`Sürüm ${revision.revision_no}`}
              aside={
                <span className="text-xs text-slate-500">
                  {draft ? "Taslak" : `Gönderildi: ${formatDateTime(revision.sent_at)}`}
                  {revision.valid_until ? ` · Geçerlilik: ${formatDate(revision.valid_until)}` : ""}
                  {offer.won_revision_id === revision.id ? " · Kazanan sürüm" : ""}
                </span>
              }
            >
              {revision.items.length === 0 ? (
                <Empty>Bu sürümde kalem yok.</Empty>
              ) : (
                <ItemsTable
                  items={revision.items.map((item) => ({
                    ...item,
                    detail: `${periodLabel(item.billing_period, item.period_months)}${item.service_id ? "" : " · katalog dışı"}`,
                  }))}
                  action={
                    editable
                      ? (item) => (
                          <ActionForm action={removeOfferItem}>
                            <input type="hidden" name="offer_id" value={id} />
                            <input type="hidden" name="id" value={item.id} />
                            <SubmitButton variant="ghost" size="sm">
                              Sil
                            </SubmitButton>
                          </ActionForm>
                        )
                      : undefined
                  }
                />
              )}
              {revision.notes && !editable ? <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{revision.notes}</p> : null}

              {editable ? (
                <>
                  <ActionForm action={addOfferItem} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
                    {ids}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <SelectField
                        id={`svc-${revision.id}`}
                        name="service_id"
                        label="Hizmet"
                        options={catalog.map((c) => ({ value: c.id, label: c.name }))}
                        placeholder="Katalog dışı kalem"
                      />
                      <Field id={`desc-${revision.id}`} name="description" label="Açıklama" hint="Boşsa hizmet adı yazılır." />
                      <Field id={`qty-${revision.id}`} name="quantity" label="Adet" inputMode="decimal" defaultValue={1} />
                      <Field id={`amt-${revision.id}`} name="unit_amount" label="Birim tutar (KDV hariç)" inputMode="decimal" required />
                      <SelectField
                        id={`per-${revision.id}`}
                        name="billing_period"
                        label="Dönem"
                        options={BILLING_PERIODS}
                        defaultValue="monthly"
                      />
                      <Field id={`mon-${revision.id}`} name="period_months" label="Özel dönem (ay)" inputMode="numeric" />
                      <Field
                        id={`vat-${revision.id}`}
                        name="vat_rate"
                        label="KDV oranı (%)"
                        inputMode="decimal"
                        hint={
                          clientVat !== null
                            ? `Boşsa müşterinin oranı: ${formatPercent(clientVat)}.`
                            : "Boşsa hizmetin katalog oranı."
                        }
                      />
                    </div>
                    <div>
                      <SubmitButton size="sm">Kalem ekle</SubmitButton>
                    </div>
                  </ActionForm>

                  <ActionForm action={updateRevision} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
                    {ids}
                    <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                      <Field
                        id={`valid-${revision.id}`}
                        name="valid_until"
                        label="Geçerlilik tarihi"
                        type="date"
                        defaultValue={revision.valid_until ?? ""}
                      />
                      <Field id={`note-${revision.id}`} name="notes" label="Sürüm notu" defaultValue={revision.notes ?? ""} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SubmitButton variant="secondary" size="sm">
                        Kaydet
                      </SubmitButton>
                      <Button type="submit" name="intent" value="send" size="sm">
                        Gönderildi olarak işaretle
                      </Button>
                      <span className="text-xs text-slate-500">Gönderilen sürüm kilitlenir.</span>
                    </div>
                  </ActionForm>
                </>
              ) : null}

              {canEdit && !draft && isLatest ? (
                <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-slate-200 pt-3">
                  <ActionForm action={winOffer} className="flex flex-wrap items-end gap-2">
                    {ids}
                    <Field id="start_date" label="Hizmet başlangıcı" type="date" defaultValue={today()} required />
                    <SubmitButton size="sm" className="mb-1">
                      Kazanıldı: müşteriye çevir
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={newRevision}>
                    {ids}
                    <SubmitButton variant="secondary" size="sm" className="mb-1">
                      Yeni sürüm aç
                    </SubmitButton>
                  </ActionForm>
                </div>
              ) : null}

              {canManage && revision.items.length > 0 && (isLatest || offer.won_revision_id === revision.id) ? (
                <ActionForm action={createProforma} className="mt-3">
                  {ids}
                  <SubmitButton variant="ghost" size="sm">
                    Bu sürümden proforma oluştur
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </Card>
          );
        })}

        {proformas.length > 0 ? (
          <Card title="Proformalar">
            <ul className="flex flex-col gap-1 text-sm">
              {proformas.map((proforma) => (
                <li key={proforma.id}>
                  <Link href={`/proformalar/${proforma.id}`} className="underline-offset-4 hover:underline">
                    {proforma.number}
                  </Link>
                  <span className="ml-2 text-xs text-slate-500">{proforma.issued_at ? "Kesildi" : "Taslak"}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {canManage ? (
          <Card title="Teklif bilgisi">
            <ActionForm action={updateOffer} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="title" label="Başlık" defaultValue={offer.title} required />
                <SelectField id="owner_id" label="Sorumlu" options={owners} placeholder="Seçilmedi" defaultValue={offer.owner_id ?? ""} />
              </div>
              <TextAreaField id="notes" label="İç not" defaultValue={offer.notes ?? ""} />
              <div className="flex gap-2">
                <SubmitButton variant="secondary" size="sm">
                  Kaydet
                </SubmitButton>
                <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                  Teklifi arşivle
                </Button>
              </div>
            </ActionForm>
            {canEdit ? (
              <ActionForm action={updateOffer} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="intent" value="lose" />
                <Field id="lost_reason" label="Kayıp nedeni" />
                <SubmitButton variant="secondary" size="sm" className="mb-1">
                  Kaybedildi olarak kapat
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        ) : null}
      </div>
    </>
  );
}
