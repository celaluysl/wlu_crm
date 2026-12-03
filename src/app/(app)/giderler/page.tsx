import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createExpense, createOtherIncome } from "@/features/finance/actions";
import { monthParam } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import {
  isMonthClosed,
  listAccounts,
  listExpenseCategories,
  listExpenses,
  listOtherIncomes,
} from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Gider ve gelir" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Gider ve gelir" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "finance.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const [expenses, incomes, closed, accounts, categories] = await Promise.all([
    listExpenses(month),
    listOtherIncomes(month),
    isMonthClosed(month),
    canManage ? listAccounts() : Promise.resolve([]),
    canManage ? listExpenseCategories() : Promise.resolve([]),
  ]);
  const accountOptions = accounts
    .filter((a) => a.is_active)
    .map((a) => ({ value: a.id, label: seesUninvoiced && a.account_kind === "uninvoiced" ? `${a.name} (faturasız)` : a.name }));
  const expenseTotal = expenses.filter((e) => !e.voided_at).reduce((sum, e) => sum + e.amount, 0);
  const incomeTotal = incomes.filter((i) => !i.voided_at).reduce((sum, i) => sum + i.amount, 0);

  return (
    <>
      <PageHeader title="Gider ve gelir" description="Giderler kasadan çıkan tutarla (KDV dahil) girilir. Devlete ödenen KDV de bir giderdir." />

      {canManage ? (
        accountOptions.length === 0 ? (
          <div className="mb-6">
            <Empty>Önce Kasa sayfasından bir kasa açın.</Empty>
          </div>
        ) : (
          <div className="mb-6 grid gap-6 xl:grid-cols-2">
            <Card title="Yeni gider">
              <ActionForm action={createExpense} className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="description" label="Açıklama" required />
                  <SelectField id="category_id" label="Kategori" options={categories} placeholder="Kategorisiz" />
                  <SelectField id="account_id" label="Kasa" options={accountOptions} placeholder="Seçin" required />
                  <Field id="expense_date" label="Tarih" type="date" defaultValue={today()} required />
                  <Field id="amount" label="Tutar (KDV dahil)" inputMode="decimal" required />
                  <Field id="vat_amount" label="İçindeki KDV" inputMode="decimal" hint="İsteğe bağlı." />
                </div>
                <div>
                  <SubmitButton size="sm">Gideri kaydet</SubmitButton>
                </div>
              </ActionForm>
            </Card>
            <Card title="Hizmet dışı gelir">
              <ActionForm action={createOtherIncome} className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="income_description" name="description" label="Açıklama" required />
                  <SelectField id="income_account" name="account_id" label="Kasa" options={accountOptions} placeholder="Seçin" required />
                  <Field id="income_date" label="Tarih" type="date" defaultValue={today()} required />
                  <Field id="income_amount" name="amount" label="Tutar" inputMode="decimal" required />
                </div>
                <div>
                  <SubmitButton size="sm">Geliri kaydet</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          </div>
        )
      ) : null}

      <MonthNav path="/giderler" month={month} closed={closed} />

      <div className="flex flex-col gap-6">
        <Card title={`Giderler · ${formatMoney(expenseTotal)}`}>
          {expenses.length === 0 ? (
            <Empty>Bu ay gider yok.</Empty>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {expenses.map((expense) => (
                <li key={expense.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${expense.voided_at ? "text-slate-400" : ""}`}>
                  <span>
                    <span className={expense.voided_at ? "line-through" : "font-medium text-slate-900"}>{expense.description}</span>
                    <KindTag kind={expense.account_kind} show={seesUninvoiced} />
                    <span className="block text-xs text-slate-500">
                      {formatDate(expense.expense_date)} · {expense.accounts?.name}
                      {expense.expense_categories?.name ? ` · ${expense.expense_categories.name}` : ""}
                      {expense.vat_amount > 0 ? ` · KDV ${formatMoney(expense.vat_amount)}` : ""}
                      {expense.voided_at ? " · iptal" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{formatMoney(expense.amount)}</span>
                    {canManage && !expense.voided_at ? <VoidForm table="expenses" id={expense.id} label="Gider" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={`Hizmet dışı gelirler · ${formatMoney(incomeTotal)}`}>
          {incomes.length === 0 ? (
            <Empty>Bu ay hizmet dışı gelir yok.</Empty>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {incomes.map((income) => (
                <li key={income.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${income.voided_at ? "text-slate-400" : ""}`}>
                  <span>
                    <span className={income.voided_at ? "line-through" : "font-medium text-slate-900"}>{income.description}</span>
                    <KindTag kind={income.account_kind} show={seesUninvoiced} />
                    <span className="block text-xs text-slate-500">
                      {formatDate(income.income_date)} · {income.accounts?.name}
                      {income.voided_at ? " · iptal" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{formatMoney(income.amount)}</span>
                    {canManage && !income.voided_at ? <VoidForm table="other_incomes" id={income.id} label="Gelir" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
