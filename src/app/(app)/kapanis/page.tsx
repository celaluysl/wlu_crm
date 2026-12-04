import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { closePeriod, payProfit, reopenPeriod, savePartnerShares } from "@/features/finance/actions";
import { monthLabel, monthParam } from "@/features/finance/labels";
import { MonthNav } from "@/features/finance/month-nav";
import { PayForm } from "@/features/finance/pay-form";
import {
  getClosePreview,
  getPeriodClose,
  isMonthClosed,
  listAccounts,
  listPartners,
  listPartnerShares,
  listPayroll,
  listReceivables,
  type PeriodTotals,
} from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { ACCOUNT_KIND_LABELS, formatDate, formatDateTime, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Ay kapanışı" };

const ROWS: { key: keyof PeriodTotals["invoiced"]; label: string; sign: 1 | -1 }[] = [
  { key: "service_income", label: "Hizmet geliri (ay içinde tahsil edilen)", sign: 1 },
  { key: "other_income", label: "Hizmet dışı gelir", sign: 1 },
  { key: "expenses", label: "Giderler", sign: -1 },
  { key: "payroll", label: "Maaşlar", sign: -1 },
  { key: "vendors", label: "Tedarikçi hakedişleri", sign: -1 },
];

function TotalsTable({ totals }: { totals: PeriodTotals }) {
  const cell = "px-3 py-1.5 text-right tabular-nums";
  const sum = (key: keyof PeriodTotals["invoiced"]) => Number(totals.invoiced[key] ?? 0) + Number(totals.uninvoiced[key] ?? 0);
  const hasTarget = sum("target") > 0;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs text-slate-500">
            <th className="px-3 py-1.5 text-left font-medium">KDV dahil tutarlar</th>
            <th className={`${cell} font-medium`}>Faturalı</th>
            <th className={`${cell} font-medium`}>Faturasız</th>
            <th className={`${cell} font-medium`}>Toplam</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key} className="border-b border-slate-100">
              <td className="px-3 py-1.5 text-slate-700">{row.label}</td>
              <td className={cell}>{formatMoney(row.sign * Number(totals.invoiced[row.key]) || 0)}</td>
              <td className={cell}>{formatMoney(row.sign * Number(totals.uninvoiced[row.key]) || 0)}</td>
              <td className={cell}>{formatMoney(row.sign * sum(row.key) || 0)}</td>
            </tr>
          ))}
          <tr className="border-b border-slate-200 font-semibold text-slate-900">
            <td className="px-3 py-2">Kâr</td>
            <td className={cell}>{formatMoney(Number(totals.invoiced.profit))}</td>
            <td className={cell}>{formatMoney(Number(totals.uninvoiced.profit))}</td>
            <td className={cell}>{formatMoney(sum("profit"))}</td>
          </tr>
          {hasTarget ? (
            <>
              <tr className="border-b border-slate-100">
                <td className="px-3 py-1.5 text-slate-700">
                  Kasada bırakılan (kasa hedefini tamamlamak için)
                  <span className="block text-xs text-slate-500">
                    Hedef {formatMoney(sum("target"))} · ay sonu kasa {formatMoney(sum("cash_end"))} · ödenmemiş borç{" "}
                    {formatMoney(sum("owed"))}
                  </span>
                </td>
                <td className={cell}>{formatMoney(-Number(totals.invoiced.reserve ?? 0) || 0)}</td>
                <td className={cell}>{formatMoney(-Number(totals.uninvoiced.reserve ?? 0) || 0)}</td>
                <td className={cell}>{formatMoney(-sum("reserve") || 0)}</td>
              </tr>
              <tr className="border-b border-slate-200 font-semibold text-slate-900">
                <td className="px-3 py-2">Ortaklara bölünecek</td>
                <td className={cell}>{formatMoney(Number(totals.invoiced.distributable ?? totals.invoiced.profit))}</td>
                <td className={cell}>{formatMoney(Number(totals.uninvoiced.distributable ?? totals.uninvoiced.profit))}</td>
                <td className={cell}>
                  {formatMoney(
                    Number(totals.invoiced.distributable ?? totals.invoiced.profit) +
                      Number(totals.uninvoiced.distributable ?? totals.uninvoiced.profit),
                  )}
                </td>
              </tr>
            </>
          ) : null}
          <tr className="text-xs text-slate-500">
            <td className="px-3 py-1.5">Bilgi: ayın alacakları (tahsil edilmeyen kâra sayılmaz)</td>
            <td className={cell}>{formatMoney(Number(totals.invoiced.billed))}</td>
            <td className={cell}>{formatMoney(Number(totals.uninvoiced.billed))}</td>
            <td className={cell}>{formatMoney(sum("billed"))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// Ortağın o aydan alacağı: maaşı ve kâr payı birlikte.
function PartnerDues({ rows }: { rows: { id: string; name: string; salary: number; share: number }[] }) {
  if (rows.length === 0) return null;
  const cell = "px-3 py-1.5 text-right tabular-nums";
  return (
    <Card title="Ortakların bu aydan alacağı">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="px-3 py-1.5 text-left font-medium">Ortak</th>
              <th className={`${cell} font-medium`}>Maaş</th>
              <th className={`${cell} font-medium`}>Kâr payı</th>
              <th className={`${cell} font-medium`}>Toplam</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-1.5 text-slate-800">{row.name}</td>
                <td className={cell}>{formatMoney(row.salary)}</td>
                <td className={cell}>{formatMoney(row.share)}</td>
                <td className={`${cell} font-semibold`}>{formatMoney(row.salary + Math.max(row.share, 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">Maaş, ayın maaş borcudur; ödemesi Maaşlar sayfasından yapılır. Eksi kâr payı ödenmez.</p>
    </Card>
  );
}

export default async function PeriodClosePage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "period.close")) {
    return (
      <>
        <PageHeader title="Ay kapanışı" />
        <Empty>Bu bölümü yalnızca ay kapatma izni olanlar görür.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const closed = await isMonthClosed(month);
  const [result, preview, accounts, partners, shares, payroll, receivables] = await Promise.all([
    getPeriodClose(month),
    closed ? Promise.resolve(null) : getClosePreview(month),
    listAccounts(),
    listPartners(),
    listPartnerShares(),
    can(user, "payroll.view") ? listPayroll(month) : Promise.resolve([]),
    listReceivables(month),
  ]);
  const monthStart = `${month}-01`;
  const shareOf = new Map<string, number>();
  const shareSource = closed
    ? result.distributions.map((d) => ({ id: d.profile_id, amount: Number(d.amount) }))
    : (preview?.preview?.distributions ?? []).map((d) => ({ id: d.profile_id, amount: Number(d.amount) }));
  for (const item of shareSource) shareOf.set(item.id, (shareOf.get(item.id) ?? 0) + item.amount);
  const dues = partners
    .map((partner) => ({
      id: partner.id,
      name: partner.name,
      salary: payroll
        .filter((p) => p.profile_id === partner.id && p.period_month === monthStart && p.status !== "cancelled")
        .reduce((sum, p) => sum + p.amount, 0),
      share: shareOf.get(partner.id) ?? 0,
    }))
    .filter((row) => row.salary !== 0 || row.share !== 0);
  const openReceivables = receivables.filter((r) => r.status !== "paid" && r.status !== "cancelled");
  const openThisMonth = openReceivables.filter((r) => r.periodMonth === monthStart);
  const carried = openReceivables.filter((r) => r.periodMonth !== monthStart);
  const totalsNow = closed ? result.close?.totals : preview?.preview?.totals;
  const both = (key: keyof PeriodTotals["invoiced"]) =>
    totalsNow ? Number(totalsNow.invoiced[key] ?? 0) + Number(totalsNow.uninvoiced[key] ?? 0) : 0;
  const accountsOf = (kind: string) =>
    accounts.filter((a) => a.is_active && a.account_kind === kind).map((a) => ({ value: a.id, label: a.name }));
  const partnerName = (id: string) => partners.find((p) => p.id === id)?.name ?? "—";
  const shareSets = [...new Set(shares.map((s) => s.valid_from))];
  const latest = shares.filter((s) => s.valid_from === shareSets[0]);

  return (
    <>
      <PageHeader
        title="Ay kapanışı"
        description="Kâr, ay içinde tahsil edilen paradan ayın giderleri, maaşları ve tedarikçi hakedişleri düşülerek hesaplanır. Kasa hedefi varsa önce kasa tamamlanır, kalan ortaklara bölünür."
      />
      <MonthNav path="/kapanis" month={month} closed={closed} />

      {totalsNow ? (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Toplam gelen para", value: formatMoney(both("service_income") + both("other_income")), alert: false },
            { label: "Gider, maaş ve tedarikçi", value: formatMoney(both("expenses") + both("payroll") + both("vendors")), alert: false },
            { label: "Ay sonu net", value: formatMoney(both("profit")), alert: both("profit") < 0 },
            {
              label: "Ortaklara bölünecek",
              value: formatMoney(
                Number(totalsNow.invoiced.distributable ?? totalsNow.invoiced.profit) +
                  Number(totalsNow.uninvoiced.distributable ?? totalsNow.uninvoiced.profit),
              ),
              alert: false,
            },
            {
              label: `Ödemesi gelmeyen müşteri (${new Set(openThisMonth.map((r) => r.clientId)).size})`,
              value: formatMoney(openThisMonth.reduce((sum, r) => sum + r.remaining, 0)),
              alert: openThisMonth.length > 0,
            },
            {
              label: "Geçmiş aylardan kalan alacak",
              value: formatMoney(carried.reduce((sum, r) => sum + r.remaining, 0)),
              alert: carried.length > 0,
            },
          ].map((tile) => (
            <div key={tile.label} className="rounded-lg border border-slate-200 px-4 py-3">
              <p className="text-xs text-slate-500">{tile.label}</p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${tile.alert ? "text-rose-700" : "text-slate-900"}`}>{tile.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-6">
        {closed && result.close ? (
          <>
            <Card title={`${monthLabel(month)} kapanış sonucu`}>
              <p className="mb-3 text-xs text-slate-500">
                {formatDateTime(result.close.closed_at)} tarihinde {result.close.closer?.full_name || result.close.closer?.email || "—"} kapattı.
              </p>
              <TotalsTable totals={result.close.totals} />
            </Card>

            <PartnerDues rows={dues} />

            <Card title="Kâr payları">
              <ul className="divide-y divide-slate-200 text-sm">
                {result.distributions.map((dist) => (
                  <li key={dist.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-slate-900">{dist.profiles?.full_name || dist.profiles?.email}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {ACCOUNT_KIND_LABELS[dist.account_kind] ?? dist.account_kind} · %{Number(dist.share_percent).toLocaleString("tr-TR")}
                      </span>
                      <span className="block text-xs text-slate-500">
                        Pay {formatMoney(dist.amount)}
                        {dist.paid > 0 ? ` · ödenen ${formatMoney(dist.paid)}` : ""} · kalan {formatMoney(dist.remaining)}
                      </span>
                    </span>
                    {dist.remaining > 0 ? (
                      <PayForm
                        action={payProfit}
                        hidden={{ distribution_id: dist.id }}
                        accounts={accountsOf(dist.account_kind)}
                        defaultAmount={dist.remaining}
                        date={today()}
                        label={dist.profiles?.full_name ?? "Ortak"}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
              {result.payouts.length > 0 ? (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <p className="mb-1 text-xs font-medium text-slate-500">Kâr payı ödemeleri</p>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {result.payouts.map((payout) => {
                      const dist = result.distributions.find((d) => d.id === payout.profit_distribution_id);
                      return (
                        <li key={payout.id} className={`flex flex-wrap items-center justify-between gap-2 py-1.5 ${payout.voided_at ? "text-slate-400" : ""}`}>
                          <span>
                            {formatDate(payout.payment_date)} · {dist?.profiles?.full_name} · {payout.accounts?.name}
                            {payout.voided_at ? ` · iptal: ${payout.void_reason ?? ""}` : ""}
                          </span>
                          <span className="flex items-center gap-3">
                            <span className={`tabular-nums ${payout.voided_at ? "line-through" : ""}`}>{formatMoney(payout.amount)}</span>
                            {!payout.voided_at ? <VoidForm table="profit_payouts" id={payout.id} label="Kâr payı ödemesi" /> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </Card>

            {can(user, "period.reopen") ? (
              <Card title="Ayı yeniden aç">
                <p className="mb-3 text-xs text-slate-500">
                  Kapanış kaydı silinmez, geçersiz işaretlenir. Ödenmiş kâr payı varsa önce o ödemeler iptal edilmelidir.
                </p>
                <ActionForm action={reopenPeriod} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="month" value={month} />
                  <Field id="reason" label="Neden" required />
                  <SubmitButton variant="secondary" size="sm" className="mb-1">
                    Yeniden aç
                  </SubmitButton>
                </ActionForm>
              </Card>
            ) : null}
          </>
        ) : preview?.preview ? (
          <>
            <Card title="Kontrol">
              <ul className="flex flex-col gap-1.5 text-sm">
                {preview.preview.checks.map((item) => (
                  <li key={item.key} className={item.ok ? "text-slate-700" : "font-medium text-rose-700"}>
                    <span aria-hidden="true">{item.ok ? "✓" : "✗"}</span> {item.message}
                  </li>
                ))}
                {preview.preview.warnings.map((warning) => (
                  <li key={warning} className="text-amber-700">
                    <span aria-hidden="true">!</span> {warning}
                  </li>
                ))}
              </ul>
            </Card>

            <Card title={`${monthLabel(month)} önizleme`}>
              <TotalsTable totals={preview.preview.totals} />
              {preview.preview.distributions.length > 0 ? (
                <ul className="mt-4 grid gap-1 border-t border-slate-200 pt-3 text-sm sm:grid-cols-2">
                  {preview.preview.distributions.map((dist) => (
                    <li key={`${dist.profile_id}-${dist.account_kind}`} className="flex justify-between gap-3">
                      <span className="text-slate-700">
                        {dist.full_name} · {ACCOUNT_KIND_LABELS[dist.account_kind] ?? dist.account_kind} · %
                        {Number(dist.share_percent).toLocaleString("tr-TR")}
                      </span>
                      <span className="tabular-nums">{formatMoney(Number(dist.amount))}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-4 border-t border-slate-200 pt-3">
                {preview.preview.can_close ? (
                  <ActionForm action={closePeriod}>
                    <input type="hidden" name="month" value={month} />
                    <SubmitButton>{monthLabel(month)} ayını kapat</SubmitButton>
                  </ActionForm>
                ) : (
                  <p className="text-sm text-slate-500">Kontroldeki eksikler giderilince ay kapatılabilir.</p>
                )}
              </div>
            </Card>
            <PartnerDues rows={dues} />
          </>
        ) : (
          <Empty>{preview?.error ?? "Önizleme hazırlanamadı."}</Empty>
        )}

        {result.history.length > 0 ? (
          <Card title="Geçersiz kılınmış kapanışlar">
            <ul className="divide-y divide-slate-200 text-sm text-slate-600">
              {result.history.map((item) => (
                <li key={item.id} className="py-1.5">
                  {formatDateTime(item.closed_at)} kapatıldı · {item.invalidated_at ? formatDateTime(item.invalidated_at) : ""} açıldı ·{" "}
                  {item.invalidate_reason}
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card title="Ortak payları">
          <p className="mb-3 text-xs text-slate-500">
            Paylar seçilen aydan itibaren geçerlidir ve toplamı tam 100 olmalıdır. Kapalı ay ve öncesi için değiştirilemez.
          </p>
          {shareSets.length === 0 ? <Empty>Henüz pay tanımlanmamış; pay tanımlanmadan ay kapatılamaz.</Empty> : null}
          <ul className="mb-4 flex flex-col gap-1 text-sm">
            {shareSets.map((from, index) => (
              <li key={from} className={index === 0 ? "text-slate-900" : "text-slate-400"}>
                <span className="font-medium">{monthLabel(from.slice(0, 7))}</span> itibarıyla:{" "}
                {shares
                  .filter((s) => s.valid_from === from)
                  .map((s) => `${partnerName(s.profile_id)} %${Number(s.share_percent).toLocaleString("tr-TR")}`)
                  .join(" · ")}
              </li>
            ))}
          </ul>
          {partners.length === 0 ? (
            <Empty>Ortak olarak kayıtlı kişi yok.</Empty>
          ) : (
            <ActionForm action={savePartnerShares} className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
              <input type="hidden" name="partner_ids" value={partners.map((p) => p.id).join(",")} />
              <Field id="valid_from" label="Başlangıç ayı" type="month" defaultValue={month} required />
              {partners.map((partner) => (
                <Field
                  key={partner.id}
                  id={`percent_${partner.id}`}
                  label={`${partner.name} (%)`}
                  inputMode="decimal"
                  defaultValue={String(latest.find((s) => s.profile_id === partner.id)?.share_percent ?? "").replace(".", ",")}
                />
              ))}
              <SubmitButton size="sm" className="mb-1">
                Payları kaydet
              </SubmitButton>
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
