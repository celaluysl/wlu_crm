import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { renewHosting } from "@/features/clients/actions";
import { listAllServices } from "@/features/clients/queries";
import { requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Hosting" };

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export default async function HostingPage() {
  await requireUser();
  const day = today();
  const soon = new Date(Date.parse(day) + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const rows = (await listAllServices())
    .filter((s) => s.isHosting && s.status !== "ended")
    .sort((a, b) => (a.renewalDate ?? "9999").localeCompare(b.renewalDate ?? "9999"));
  const overdue = rows.filter((r) => r.renewalDate !== null && r.renewalDate < day).length;
  const upcoming = rows.filter((r) => r.renewalDate !== null && r.renewalDate >= day && r.renewalDate <= soon).length;
  const yearly = rows.reduce((sum, r) => sum + (r.price?.amount ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Hosting"
        description="Hosting kayıtları, yenileme tarihine göre. Yenilenen kaydın tarihi “Yenilendi” ile bir yıl ileri alınır. Yeni hosting, müşteri sayfasından hosting hizmeti eklenerek açılır."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Kayıt", value: String(rows.length), alert: false },
          { label: "Yenileme tarihi geçmiş", value: String(overdue), alert: overdue > 0 },
          { label: "30 gün içinde yenilenecek", value: String(upcoming), alert: false },
          { label: "Yıllık toplam", value: formatMoney(yearly), alert: false },
        ].map((tile) => (
          <div key={tile.label} className="rounded-lg border border-slate-200 px-4 py-3">
            <p className="text-xs text-slate-500">{tile.label}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${tile.alert ? "text-rose-700" : "text-slate-900"}`}>{tile.value}</p>
          </div>
        ))}
      </div>

      <Card title={`Hosting kayıtları (${rows.length})`}>
        {rows.length === 0 ? <Empty>Hosting kaydı yok.</Empty> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[54rem] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2 pr-3 font-medium">Alan adı</th>
                <th className="py-2 pr-3 font-medium">Müşteri</th>
                <th className="py-2 pr-3 font-medium">Yenileme</th>
                <th className="py-2 pr-3 text-right font-medium">Kalan gün</th>
                <th className="py-2 pr-3 font-medium">Not</th>
                <th className="py-2 pr-3 text-right font-medium">Yıllık ücret</th>
                <th className="py-2 font-medium">
                  <span className="sr-only">İşlem</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => {
                const late = row.renewalDate !== null && row.renewalDate < day;
                const near = row.renewalDate !== null && !late && row.renewalDate <= soon;
                return (
                  <tr key={row.id}>
                    <td className="py-2 pr-3">
                      <Link
                        href={`/musteriler/${row.clientId}/hizmetler/${row.id}`}
                        className="font-medium text-slate-900 underline-offset-4 hover:underline"
                      >
                        {row.domain ?? row.name}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      <Link href={`/musteriler/${row.clientId}`} className="text-slate-700 underline-offset-4 hover:underline">
                        {row.client}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      <span className={late ? "font-medium text-rose-700" : "text-slate-700"}>{formatDate(row.renewalDate)}</span>
                      {late ? <Badge className="ml-2 bg-rose-100 text-rose-800">Geçmiş</Badge> : null}
                      {near ? <Badge className="ml-2 bg-amber-100 text-amber-800">Yakında</Badge> : null}
                    </td>
                    <td className={`py-2 pr-3 text-right tabular-nums ${late ? "font-medium text-rose-700" : near ? "text-amber-700" : "text-slate-700"}`}>
                      {row.renewalDate ? daysBetween(day, row.renewalDate) : "—"}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">{row.hostingNotes}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row.price ? formatMoney(row.price.amount ?? 0) : "—"}</td>
                    <td className="py-2 text-right">
                      {row.hostingId && row.renewalDate ? (
                        <ActionForm action={renewHosting} className="inline-flex flex-col items-end">
                          <input type="hidden" name="id" value={row.hostingId} />
                          <SubmitButton variant="secondary" size="sm">
                            Yenilendi (+1 yıl)
                          </SubmitButton>
                        </ActionForm>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
