import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { addProformaItem, removeProformaItem, updateProforma } from "@/features/sales/actions";
import { ItemsTable } from "@/features/sales/items-table";
import { getProforma } from "@/features/sales/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Proforma" };

export default async function ProformaPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id) || !can(user, "sales.view")) notFound();
  const detail = await getProforma(id);
  if (!detail) notFound();
  const { proforma, items } = detail;
  const issued = Boolean(proforma.issued_at);
  const canManage = can(user, "sales.manage");
  const editable = canManage && !issued;

  return (
    <>
      <p className="mb-2 text-sm print:hidden">
        <Link href="/proformalar" className="text-slate-600 underline-offset-4 hover:underline">
          ← Proformalar
        </Link>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <PageHeader title={`Proforma ${proforma.number}`} description={`Belge tarihi: ${formatDate(proforma.issue_date)}`} />
        {issued ? (
          <Badge className="mt-1.5 bg-emerald-100 text-emerald-800">Kesildi · {formatDateTime(proforma.issued_at)}</Badge>
        ) : (
          <Badge className="mt-1.5">Taslak</Badge>
        )}
      </div>
      {proforma.offers ? (
        <p className="mb-4 text-sm print:hidden">
          Teklif:{" "}
          <Link href={`/teklifler/${proforma.offers.id}`} className="underline">
            {proforma.offers.number}
          </Link>
        </p>
      ) : null}

      <div className="flex flex-col gap-6">
        <Card title="Alıcı">
          {editable ? (
            <ActionForm action={updateProforma} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field id="recipient_name" label="Alıcı adı / unvan" defaultValue={proforma.recipient_name} required />
                <Field id="recipient_tax_office" label="Vergi dairesi" defaultValue={proforma.recipient_tax_office ?? ""} />
                <Field id="recipient_tax_number" label="Vergi / TC no" defaultValue={proforma.recipient_tax_number ?? ""} />
                <Field id="issue_date" label="Belge tarihi" type="date" defaultValue={proforma.issue_date} required />
                <div className="sm:col-span-2">
                  <Field id="recipient_address" label="Adres" defaultValue={proforma.recipient_address ?? ""} />
                </div>
                <div className="sm:col-span-2">
                  <Field id="notes" label="Not" defaultValue={proforma.notes ?? ""} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SubmitButton variant="secondary" size="sm">
                  Kaydet
                </SubmitButton>
                <Button type="submit" name="intent" value="issue" size="sm">
                  Proformayı kes
                </Button>
                <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                  Arşivle
                </Button>
                <span className="text-xs text-slate-500">Kesilen proforma kilitlenir.</span>
              </div>
            </ActionForm>
          ) : (
            <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
              <dt className="text-slate-500">Alıcı</dt>
              <dd>{proforma.recipient_name}</dd>
              <dt className="text-slate-500">Vergi dairesi</dt>
              <dd>{proforma.recipient_tax_office ?? "—"}</dd>
              <dt className="text-slate-500">Vergi / TC no</dt>
              <dd>{proforma.recipient_tax_number ?? "—"}</dd>
              <dt className="text-slate-500">Adres</dt>
              <dd>{proforma.recipient_address ?? "—"}</dd>
              {proforma.notes ? (
                <>
                  <dt className="text-slate-500">Not</dt>
                  <dd className="whitespace-pre-wrap">{proforma.notes}</dd>
                </>
              ) : null}
            </dl>
          )}
        </Card>

        <Card title="Kalemler">
          {items.length === 0 ? (
            <Empty>Kalem eklenmemiş.</Empty>
          ) : (
            <ItemsTable
              items={items}
              currency={proforma.currency}
              action={
                editable
                  ? (item) => (
                      <ActionForm action={removeProformaItem}>
                        <input type="hidden" name="proforma_id" value={id} />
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
          {editable ? (
            <ActionForm action={addProformaItem} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
              <input type="hidden" name="proforma_id" value={id} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field id="description" label="Açıklama" required />
                <Field id="quantity" label="Adet" inputMode="decimal" defaultValue={1} />
                <Field id="unit_amount" label="Birim tutar (KDV hariç)" inputMode="decimal" required />
                <Field id="vat_rate" label="KDV oranı (%)" inputMode="decimal" hint="Boşsa müşterinin oranı, yoksa %20." />
              </div>
              <div>
                <SubmitButton size="sm">Kalem ekle</SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </Card>
      </div>
    </>
  );
}
