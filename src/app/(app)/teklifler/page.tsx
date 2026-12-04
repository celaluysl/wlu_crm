import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createOffer } from "@/features/sales/actions";
import { listClientOptions, listOffers } from "@/features/sales/queries";
import { OFFER_STATUS } from "@/features/sales/totals";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Teklifler" };

export default async function OffersPage() {
  const user = await requireUser();
  if (!can(user, "sales.view")) {
    return (
      <>
        <PageHeader title="Teklifler" />
        <Empty>Bu bölümü görmek için satış izni gerekir.</Empty>
      </>
    );
  }
  const canManage = can(user, "sales.manage");
  const [offers, clients] = await Promise.all([listOffers(), canManage ? listClientOptions() : Promise.resolve([])]);

  return (
    <>
      <PageHeader
        title="Teklifler"
        description={`${offers.length} teklif${offers.some((o) => o.warning) ? ` · ${offers.filter((o) => o.warning).length} tanesi ilgi bekliyor` : ""}`}
      />
      {canManage ? (
        <details className="mb-6 rounded-lg border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-900">Mevcut müşteriye yeni teklif</summary>
          <p className="mt-2 text-xs text-slate-500">Yeni müşteri adayı için teklifi lead sayfasından hazırlayın.</p>
          <ActionForm action={createOffer} className="mt-3 flex flex-wrap items-end gap-2">
            <SelectField id="client_id" label="Müşteri" options={clients} placeholder="Seçin" required />
            <Field id="title" label="Teklif başlığı" required />
            <SubmitButton className="mb-0.5">Teklif hazırla</SubmitButton>
          </ActionForm>
        </details>
      ) : null}

      {offers.length === 0 ? (
        <Empty>Henüz teklif yok.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">No</th>
                <th className="px-3 py-2 font-medium">Başlık</th>
                <th className="px-3 py-2 font-medium">Kime</th>
                <th className="px-3 py-2 font-medium">Sorumlu</th>
                <th className="px-3 py-2 font-medium">Tarih</th>
                <th className="px-3 py-2 font-medium">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {offers.map((offer) => {
                const status = OFFER_STATUS[offer.status] ?? OFFER_STATUS.draft;
                return (
                  <tr key={offer.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 tabular-nums text-slate-600">{offer.number}</td>
                    <td className="px-3 py-2">
                      <Link href={`/teklifler/${offer.id}`} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                        {offer.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{offer.party}</td>
                    <td className="px-3 py-2 text-slate-700">{offer.owner ?? "—"}</td>
                    <td className="px-3 py-2 text-slate-700">{formatDate(offer.createdAt)}</td>
                    <td className="px-3 py-2">
                      <Badge className={status.className}>{status.label}</Badge>
                      {offer.warning ? <span className="ml-2 text-xs font-medium text-rose-700">{offer.warning}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
