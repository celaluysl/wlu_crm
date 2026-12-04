import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { SummaryStrip } from "@/components/ui/summary";
import { updateInvoice } from "@/features/finance/actions";
import { monthLabel, monthParam } from "@/features/finance/labels";
import { MonthNav } from "@/features/finance/month-nav";
import { listInvoices, listUninvoicedReceivables } from "@/features/finance/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Faturalar" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Faturalar" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "finance.manage");
  const [invoices, waiting] = await Promise.all([listInvoices(month), listUninvoicedReceivables(month)]);
  const live = invoices.filter((i) => !i.cancelled);
  const sum = (key: "net" | "vat" | "gross") => live.reduce((total, i) => total + i[key], 0);
  const input = "h-8 rounded border border-slate-300 px-2 text-xs";

  return (
    <>
      <PageHeader
        title="Faturalar"
        description="Kesilen faturaların kaydı. Fatura, Alacaklar sayfasında alacağa numara yazılarak açılır; tutarı bağlı alacaklardan gelir."
      />
      <MonthNav path="/faturalar" month={month} />
      <SummaryStrip
        items={[
          { label: `${monthLabel(month)} faturası`, value: String(live.length) },
          { label: "KDV hariç", value: formatMoney(sum("net")) },
          { label: "KDV", value: formatMoney(sum("vat")) },
          {
            label: "Faturası kesilmemiş alacak",
            value: String(waiting.length),
            tone: waiting.length > 0 ? "warn" : undefined,
            href: "#bekleyen",
          },
        ]}
      />

      <div className="flex flex-col gap-6">
        <Card title={`${monthLabel(month)} · ${live.length} fatura · ${formatMoney(sum("gross"))}`}>
          {invoices.length === 0 ? (
            <Empty>Bu ay kesilmiş fatura yok.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">No</th>
                    <th className="py-2 pr-3 font-medium">Tarih</th>
                    <th className="py-2 pr-3 font-medium">Müşteri</th>
                    <th className="py-2 pr-3 font-medium">Karşıladığı alacaklar</th>
                    <th className="py-2 pr-3 text-right font-medium">KDV hariç</th>
                    <th className="py-2 pr-3 text-right font-medium">KDV</th>
                    <th className="py-2 text-right font-medium">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className={invoice.cancelled ? "text-slate-400" : ""}>
                      <td className="py-2 pr-3 align-top font-medium tabular-nums">
                        {invoice.number}
                        {invoice.cancelled ? <Badge className="ml-1.5 bg-slate-200 text-slate-600">İptal</Badge> : null}
                      </td>
                      <td className="py-2 pr-3 align-top">{formatDate(invoice.issueDate)}</td>
                      <td className="py-2 pr-3 align-top">
                        <Link href={`/musteriler/${invoice.clientId}`} className="underline-offset-4 hover:underline">
                          {invoice.client}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 align-top text-xs">
                        {invoice.lines.length === 0 ? (
                          <span>{invoice.cancelled ? "—" : "Bağlı alacak yok"}</span>
                        ) : (
                          <ul>
                            {invoice.lines.map((line) => (
                              <li key={line.id}>
                                {line.description ?? monthLabel(line.month)} · {formatMoney(line.gross)}
                              </li>
                            ))}
                          </ul>
                        )}
                        {invoice.notes ? <p className="mt-1 text-slate-500">{invoice.notes}</p> : null}
                        {canManage && !invoice.cancelled ? (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-slate-500 hover:text-slate-900">Düzelt</summary>
                            <ActionForm action={updateInvoice} className="mt-1 flex flex-wrap items-center gap-1.5">
                              <input type="hidden" name="id" value={invoice.id} />
                              <input name="number" required defaultValue={invoice.number} aria-label="Fatura numarası" className={`${input} w-32`} />
                              <input name="issue_date" type="date" required defaultValue={invoice.issueDate} aria-label="Fatura tarihi" className={input} />
                              <input name="notes" defaultValue={invoice.notes ?? ""} placeholder="Not" aria-label="Not" className={`${input} w-40`} />
                              <SubmitButton variant="secondary" size="sm">
                                Kaydet
                              </SubmitButton>
                            </ActionForm>
                            <ActionForm action={updateInvoice} className="mt-1">
                              <input type="hidden" name="id" value={invoice.id} />
                              <input type="hidden" name="intent" value="cancel" />
                              <SubmitButton variant="ghost" size="sm">
                                Faturayı iptal et (alacakları serbest kalır)
                              </SubmitButton>
                            </ActionForm>
                          </details>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-right align-top tabular-nums">{formatMoney(invoice.net)}</td>
                      <td className="py-2 pr-3 text-right align-top tabular-nums">{formatMoney(invoice.vat)}</td>
                      <td className="py-2 text-right align-top font-medium tabular-nums">{formatMoney(invoice.gross)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card id="bekleyen" title={`Faturası kesilmemiş alacaklar (${waiting.length})`}>
          {waiting.length === 0 ? (
            <Empty>Faturalı alacakların hepsine fatura bağlanmış.</Empty>
          ) : (
            <>
              <p className="mb-2 text-xs text-slate-500">
                {monthLabel(month)} ve öncesinde doğmuş faturalı alacaklar. Numara, Alacaklar sayfasında ilgili ayda yazılır.
              </p>
              <ul className="divide-y divide-slate-200 text-sm">
                {waiting.slice(0, 100).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span>
                      <Link href={`/musteriler/${r.clientId}`} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                        {r.client}
                      </Link>
                      <span className="text-slate-600"> · {r.description ?? monthLabel(r.month)}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums text-slate-700">{formatMoney(r.gross)}</span>
                      <Link href={`/alacaklar?ay=${r.month}`} className="text-xs text-slate-500 underline underline-offset-4 hover:text-slate-900">
                        {monthLabel(r.month)} alacakları →
                      </Link>
                    </span>
                  </li>
                ))}
              </ul>
              {waiting.length > 100 ? <p className="mt-2 text-xs text-slate-500">İlk 100 kayıt gösteriliyor.</p> : null}
            </>
          )}
        </Card>
      </div>
    </>
  );
}
