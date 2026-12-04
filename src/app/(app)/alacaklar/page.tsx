import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createReceivable, generateReceivables, updateReceivable } from "@/features/finance/actions";
import { KIND_OPTIONS, monthBounds, monthLabel, monthParam, RECEIVABLE_STATUS } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import { isMonthClosed, listReceivables } from "@/features/finance/queries";
import { listClientOptions } from "@/features/sales/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, formatPercent, today } from "@/lib/format";

export const metadata: Metadata = { title: "Alacaklar" };

export default async function ReceivablesPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Alacaklar" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const { start } = monthBounds(month);
  const canManage = can(user, "finance.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const canConvert = can(user, "receivables.convert_type") && seesUninvoiced;
  const [receivables, closed, clients] = await Promise.all([
    listReceivables(month),
    isMonthClosed(month),
    canManage ? listClientOptions() : Promise.resolve([]),
  ]);
  const live = receivables.filter((r) => r.status !== "cancelled");
  const ofMonth = live.filter((r) => r.periodMonth === start);
  const carried = live.filter((r) => r.periodMonth !== start);
  const sum = (rows: typeof live, key: "gross" | "allocated" | "remaining") => rows.reduce((total, r) => total + r[key], 0);

  return (
    <>
      <PageHeader title="Alacaklar" description="Tutarlar KDV dahildir. Durum, sayılan tahsilatlardan hesaplanır." />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <MonthNav path="/alacaklar" month={month} closed={closed} />
        <Link href={`/alacaklar/yillik?yil=${month.slice(0, 4)}`} className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline">
          Yıllık tablo →
        </Link>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm text-slate-600">{monthLabel(month)} alacağı</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(sum(ofMonth, "gross"))}</p>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm text-slate-600">Bu aydan tahsil edilen</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatMoney(sum(ofMonth, "allocated"))}</p>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm text-slate-600">Açık alacak (önceki aylar dahil)</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-rose-700">{formatMoney(sum(live, "remaining"))}</p>
          {carried.length > 0 ? <p className="text-xs text-slate-500">{carried.length} alacak önceki aylardan</p> : null}
        </div>
      </div>

      {canManage && !closed ? (
        <div className="mb-6 grid gap-6 xl:grid-cols-2">
          <Card title="Dönem alacaklarını üret">
            <p className="mb-3 text-sm text-slate-600">
              Aktif hizmetlerin {monthLabel(month)} alacaklarını fiyatlarından üretir. Tekrar basmak zararsızdır; var olan
              alacak yeniden üretilmez.
            </p>
            <ActionForm action={generateReceivables}>
              <input type="hidden" name="month" value={month} />
              <SubmitButton>Alacakları üret</SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Elle alacak">
            <ActionForm action={createReceivable} className="flex flex-col gap-3">
              <input type="hidden" name="month" value={month} />
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField id="client_id" label="Müşteri" options={clients} placeholder="Seçin" required />
                <Field id="description" label="Açıklama" />
                <Field id="net_amount" label="Tutar (KDV hariç)" inputMode="decimal" required />
                <Field id="vat_rate" label="KDV oranı (%)" inputMode="decimal" hint="Boşsa müşterinin oranı, yoksa %20." />
                <Field id="due_date" label="Vade" type="date" defaultValue={today()} required />
                {seesUninvoiced ? (
                  <SelectField id="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" />
                ) : null}
              </div>
              <div>
                <SubmitButton size="sm">Alacak ekle</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>
      ) : null}

      {receivables.length === 0 ? (
        <Empty>Bu ay için alacak yok.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">Müşteri</th>
                <th className="px-3 py-2 font-medium">Açıklama</th>
                <th className="px-3 py-2 font-medium">Vade</th>
                <th className="px-3 py-2 font-medium">Durum</th>
                <th className="px-3 py-2 text-right font-medium">Toplam</th>
                <th className="px-3 py-2 text-right font-medium">Kalan</th>
                {canManage ? <th className="px-3 py-2 font-medium">İşlem</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {receivables.map((r) => {
                const status = RECEIVABLE_STATUS[r.status] ?? RECEIVABLE_STATUS.pending;
                const untouched = r.allocated === 0 && !r.invoiceNumber && r.status !== "cancelled";
                return (
                  <tr key={r.id} className={r.status === "cancelled" ? "text-slate-400" : ""}>
                    <td className="px-3 py-2">
                      <Link href={`/musteriler/${r.clientId}`} className="font-medium underline-offset-4 hover:underline">
                        {r.client}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      {r.description ?? "—"}
                      <KindTag kind={r.accountKind} show={seesUninvoiced} />
                      {r.invoiceNumber ? <span className="ml-1.5 text-xs text-slate-500">Fatura {r.invoiceNumber}</span> : null}
                    </td>
                    <td className="px-3 py-2">{formatDate(r.dueDate)}</td>
                    <td className="px-3 py-2">
                      <Badge className={status.className}>{status.label}</Badge>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(r.gross)}
                      {r.accountKind === "invoiced" ? (
                        <span className="block text-xs text-slate-500">
                          {formatMoney(r.net)} + KDV {formatPercent(r.vatRate)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.remaining)}</td>
                    {canManage ? (
                      <td className="px-3 py-2">
                        {r.status === "cancelled" ? null : (
                          <details>
                            <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-900">İşlemler</summary>
                            <div className="mt-2 flex flex-col gap-2">
                              {r.accountKind === "invoiced" && !r.invoiceNumber ? (
                                <ActionForm action={updateReceivable} className="flex flex-wrap items-center gap-1.5">
                                  <input type="hidden" name="id" value={r.id} />
                                  <input type="hidden" name="client_id" value={r.clientId} />
                                  <input type="hidden" name="intent" value="invoice" />
                                  <input name="invoice_number" required placeholder="Fatura no" aria-label="Fatura numarası" className="h-8 w-32 rounded border border-slate-300 px-2 text-xs" />
                                  <input name="issue_date" type="date" required defaultValue={today()} aria-label="Fatura tarihi" className="h-8 rounded border border-slate-300 px-2 text-xs" />
                                  <SubmitButton variant="secondary" size="sm">
                                    Fatura bağla
                                  </SubmitButton>
                                </ActionForm>
                              ) : null}
                              {untouched ? (
                                <ActionForm action={updateReceivable} className="flex flex-wrap items-center gap-1.5">
                                  <input type="hidden" name="id" value={r.id} />
                                  <input name="cancel_reason" placeholder="İptal nedeni" aria-label="İptal nedeni" className="h-8 w-32 rounded border border-slate-300 px-2 text-xs" />
                                  <Button type="submit" name="intent" value="cancel" variant="secondary" size="sm">
                                    Alacağı iptal et
                                  </Button>
                                  {canConvert ? (
                                    <Button type="submit" name="intent" value="convert" variant="ghost" size="sm">
                                      {r.accountKind === "invoiced" ? "Faturasıza çevir" : "Faturalıya çevir"}
                                    </Button>
                                  ) : null}
                                </ActionForm>
                              ) : null}
                            </div>
                          </details>
                        )}
                      </td>
                    ) : null}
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
