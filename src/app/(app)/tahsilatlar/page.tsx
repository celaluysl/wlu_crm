import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPayment } from "@/features/finance/actions";
import { monthParam } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import { isMonthClosed, listAccounts, listPayments } from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { listClientOptions } from "@/features/sales/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Tahsilatlar" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Tahsilatlar" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "finance.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const [payments, closed, accounts, clients] = await Promise.all([
    listPayments(month),
    isMonthClosed(month),
    canManage ? listAccounts() : Promise.resolve([]),
    canManage ? listClientOptions() : Promise.resolve([]),
  ]);
  const accountOptions = accounts
    .filter((a) => a.is_active)
    .map((a) => ({ value: a.id, label: seesUninvoiced && a.account_kind === "uninvoiced" ? `${a.name} (faturasız)` : a.name }));
  const total = payments.filter((p) => !p.voided_at).reduce((sum, p) => sum + p.amount, 0);

  return (
    <>
      <PageHeader title="Tahsilatlar" description="Tahsilat girilince kasaya düşer ve müşterinin en eski açık alacaklarına sayılır." />

      {canManage ? (
        <div className="mb-6">
          <Card title="Yeni tahsilat" id="yeni">
            {accountOptions.length === 0 ? (
              <Empty>Önce Kasa sayfasından bir kasa açın.</Empty>
            ) : (
              <ActionForm action={createPayment} className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <SelectField id="client_id" label="Müşteri" options={clients} placeholder="Seçin" required />
                  <SelectField id="account_id" label="Kasa" options={accountOptions} placeholder="Seçin" required />
                  <Field id="payment_date" label="Tarih" type="date" defaultValue={today()} required />
                  <Field id="amount" label="Tutar (KDV dahil)" inputMode="decimal" required />
                  <Field id="notes" label="Not" />
                </div>
                <p className="text-xs text-slate-500">
                  Faturalı kasaya giren para yalnızca faturalı alacaklara, faturasız kasaya giren yalnızca faturasız alacaklara sayılır.
                </p>
                <div>
                  <SubmitButton>Tahsilatı kaydet</SubmitButton>
                </div>
              </ActionForm>
            )}
          </Card>
        </div>
      ) : null}

      <MonthNav path="/tahsilatlar" month={month} closed={closed} />
      <p className="mb-3 text-sm text-slate-700">
        Ayın tahsilatı: <span className="font-semibold tabular-nums">{formatMoney(total)}</span>
      </p>

      {payments.length === 0 ? (
        <Empty>Bu ay tahsilat yok.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">Tarih</th>
                <th className="px-3 py-2 font-medium">Müşteri</th>
                <th className="px-3 py-2 font-medium">Kasa</th>
                <th className="px-3 py-2 font-medium">Not</th>
                <th className="px-3 py-2 text-right font-medium">Tutar</th>
                <th className="px-3 py-2 text-right font-medium">Açıkta</th>
                {canManage ? <th className="px-3 py-2" /> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.map((payment) => (
                <tr key={payment.id} className={payment.voided_at ? "text-slate-400" : ""}>
                  <td className="px-3 py-2">{formatDate(payment.payment_date)}</td>
                  <td className="px-3 py-2 font-medium">{payment.clients?.name}</td>
                  <td className="px-3 py-2">
                    {payment.accounts?.name}
                    <KindTag kind={payment.account_kind} show={seesUninvoiced} />
                  </td>
                  <td className="px-3 py-2">
                    {payment.voided_at ? `İptal: ${payment.void_reason ?? ""}` : (payment.notes ?? "—")}
                  </td>
                  <td className={`px-3 py-2 text-right tabular-nums ${payment.voided_at ? "line-through" : ""}`}>
                    {formatMoney(payment.amount)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {payment.unallocated > 0 ? formatMoney(payment.unallocated) : "—"}
                  </td>
                  {canManage ? (
                    <td className="px-3 py-2">
                      {payment.voided_at ? null : <VoidForm table="payments" id={payment.id} label="Tahsilat" />}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
