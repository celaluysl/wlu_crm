import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { listActiveProfiles } from "@/features/clients/queries";
import { cancelPayable, createPayrollEntry, generatePayroll, payPayroll, saveSalary } from "@/features/finance/actions";
import { KIND_OPTIONS, monthLabel, monthParam, RECEIVABLE_STATUS } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import { PayForm } from "@/features/finance/pay-form";
import { isMonthClosed, listAccounts, listPayroll, listSalaries } from "@/features/finance/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Maaşlar" };

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "payroll.view")) {
    return (
      <>
        <PageHeader title="Maaşlar" />
        <Empty>Bu bölümü görmek için maaşları görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "payroll.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const [salaries, payroll, closed, accounts, people] = await Promise.all([
    listSalaries(),
    listPayroll(month),
    isMonthClosed(month),
    listAccounts(),
    listActiveProfiles(),
  ]);
  const accountsOf = (kind: string) =>
    accounts.filter((a) => a.is_active && a.account_kind === kind).map((a) => ({ value: a.id, label: a.name }));
  const live = payroll.filter((p) => p.status !== "cancelled");
  const name = (profile: { full_name: string | null; email: string } | null) => profile?.full_name || profile?.email || "";
  // Kişi ve hesap türü başına geçerli (en yeni) maaş satırı.
  const current = new Set<string>();
  const salaryRows = salaries.map((salary) => {
    const key = `${salary.profile_id}:${salary.account_kind}`;
    const isCurrent = !current.has(key) && salary.valid_from <= today();
    if (isCurrent) current.add(key);
    return { ...salary, isCurrent };
  });

  return (
    <>
      <PageHeader title="Maaşlar" description="Ortak maaşları da buradadır; maaş giderdir ve kârdan önce düşülür." />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <MonthNav path="/maaslar" month={month} closed={closed} />
        <Link href={`/maaslar/yillik?yil=${month.slice(0, 4)}`} className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline">
          Yıllık tablo →
        </Link>
      </div>

      <div className="flex flex-col gap-6">
        <Card
          title={`${monthLabel(month)} · toplam ${formatMoney(live.reduce((s, p) => s + p.amount, 0))} · kalan ${formatMoney(live.reduce((s, p) => s + p.remaining, 0))}`}
        >
          {canManage && !closed ? (
            <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-slate-200 pb-4">
              <ActionForm action={generatePayroll}>
                <input type="hidden" name="month" value={month} />
                <SubmitButton size="sm">Maaşları üret</SubmitButton>
              </ActionForm>
              <ActionForm action={createPayrollEntry} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="month" value={month} />
                <SelectField id="extra_profile" name="profile_id" label="Ek ödeme (prim, avans)" options={people} placeholder="Kişi" required />
                <Field id="extra_amount" name="amount" label="Tutar" inputMode="decimal" required />
                <Field id="extra_description" name="description" label="Açıklama" />
                {seesUninvoiced ? (
                  <SelectField id="extra_kind" name="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" />
                ) : null}
                <SubmitButton variant="secondary" size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            </div>
          ) : null}
          {payroll.length === 0 ? (
            <Empty>Bu ay için maaş kaydı yok.</Empty>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {payroll.map((entry) => {
                const status = RECEIVABLE_STATUS[entry.status] ?? RECEIVABLE_STATUS.pending;
                return (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-slate-900">{name(entry.profiles)}</span>
                      <KindTag kind={entry.account_kind} show={seesUninvoiced} />
                      <Badge className={`ml-2 ${status.className}`}>{status.label}</Badge>
                      <span className="block text-xs text-slate-500">
                        {entry.description ?? "—"} · {formatMoney(entry.amount)}
                        {entry.paid > 0 ? ` · ödenen ${formatMoney(entry.paid)}` : ""}
                      </span>
                    </span>
                    {canManage && entry.remaining > 0 && entry.status !== "cancelled" ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <PayForm
                          action={payPayroll}
                          hidden={{ entry_id: entry.id }}
                          accounts={accountsOf(entry.account_kind)}
                          defaultAmount={entry.remaining}
                          date={today()}
                          label={name(entry.profiles)}
                        />
                        {entry.paid === 0 ? (
                          <ActionForm action={cancelPayable}>
                            <input type="hidden" name="table" value="payroll_entries" />
                            <input type="hidden" name="id" value={entry.id} />
                            <SubmitButton variant="ghost" size="sm">
                              İptal
                            </SubmitButton>
                          </ActionForm>
                        ) : null}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Maaş tanımları">
          <p className="mb-3 text-xs text-slate-500">
            Maaş değişince eski satır silinmez; yeni tarihli satır eklenir. Faturalı ve faturasız kısım ayrı satırdır.
          </p>
          {salaryRows.length === 0 ? <Empty>Henüz maaş tanımlanmamış.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {salaryRows.map((salary) => (
              <li key={salary.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${salary.isCurrent ? "" : "text-slate-400"}`}>
                <span>
                  <span className={salary.isCurrent ? "font-medium text-slate-900" : ""}>{name(salary.profiles)}</span>
                  <KindTag kind={salary.account_kind} show={seesUninvoiced} />
                  <span className="ml-2 text-xs">{formatDate(salary.valid_from)} tarihinden itibaren</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums">{formatMoney(salary.amount)}</span>
                  {canManage ? (
                    <ActionForm action={saveSalary}>
                      <input type="hidden" name="id" value={salary.id} />
                      <SubmitButton variant="ghost" size="sm">
                        Kaldır
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          {canManage ? (
            <ActionForm action={saveSalary} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
              <SelectField id="profile_id" label="Kişi" options={people} placeholder="Seçin" required />
              <Field id="amount" label="Aylık maaş" inputMode="decimal" required />
              <Field id="valid_from" label="Geçerlilik başlangıcı" type="date" defaultValue={today()} required />
              {seesUninvoiced ? <SelectField id="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" /> : null}
              <SubmitButton size="sm" className="mb-1">
                Maaş ekle
              </SubmitButton>
            </ActionForm>
          ) : null}
        </Card>
      </div>
    </>
  );
}
