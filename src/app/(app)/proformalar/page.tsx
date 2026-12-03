import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createProforma } from "@/features/sales/actions";
import { listClientOptions, listProformas } from "@/features/sales/queries";
import { totals } from "@/features/sales/totals";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Proformalar" };

export default async function ProformasPage() {
  const user = await requireUser();
  if (!can(user, "sales.view")) {
    return (
      <>
        <PageHeader title="Proformalar" />
        <Empty>Bu bölümü görmek için satış izni gerekir.</Empty>
      </>
    );
  }
  const canManage = can(user, "sales.manage");
  const [proformas, clients] = await Promise.all([listProformas(), canManage ? listClientOptions() : Promise.resolve([])]);

  return (
    <>
      <PageHeader title="Proformalar" description={`${proformas.length} proforma`} />
      {canManage ? (
        <details className="mb-6 rounded-lg border border-slate-200 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-900">Yeni proforma</summary>
          <p className="mt-2 text-xs text-slate-500">
            Müşteri seçilirse unvan ve vergi bilgisi kayıttan alınır. Tekliften proforma için teklif sayfasını kullanın.
          </p>
          <ActionForm action={createProforma} className="mt-3 flex flex-wrap items-end gap-2">
            <SelectField id="client_id" label="Müşteri" options={clients} placeholder="Kayıtlı müşteri değil" />
            <Field id="recipient_name" label="Alıcı adı" hint="Müşteri seçilmediyse." />
            <SubmitButton className="mb-0.5">Proforma hazırla</SubmitButton>
          </ActionForm>
        </details>
      ) : null}

      {proformas.length === 0 ? (
        <Empty>Henüz proforma yok.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">No</th>
                <th className="px-3 py-2 font-medium">Alıcı</th>
                <th className="px-3 py-2 font-medium">Tarih</th>
                <th className="px-3 py-2 font-medium">Durum</th>
                <th className="px-3 py-2 text-right font-medium">Toplam (KDV dahil)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {proformas.map((proforma) => (
                <tr key={proforma.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    <Link href={`/proformalar/${proforma.id}`} className="font-medium tabular-nums text-slate-900 underline-offset-4 hover:underline">
                      {proforma.number}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{proforma.recipient_name}</td>
                  <td className="px-3 py-2 text-slate-700">{formatDate(proforma.issue_date)}</td>
                  <td className="px-3 py-2">
                    {proforma.issued_at ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Kesildi</Badge>
                    ) : (
                      <Badge>Taslak</Badge>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatMoney(totals(proforma.proforma_items).gross, proforma.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
