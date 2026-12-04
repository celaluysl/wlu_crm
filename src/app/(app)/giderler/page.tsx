import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createExpense, createOtherIncome, saveRecurringExpense } from "@/features/finance/actions";
import { monthParam } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import {
  isMonthClosed,
  listAccounts,
  listExpenseCategories,
  listExpenses,
  listOtherIncomes,
  listRecurringExpenses,
} from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

const FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Aylık tekrar" },
  { value: "on_demand", label: "İhtiyaca göre" },
];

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
  const [expenses, incomes, closed, accounts, categories, recurring] = await Promise.all([
    listExpenses(month),
    listOtherIncomes(month),
    isMonthClosed(month),
    canManage ? listAccounts() : Promise.resolve([]),
    canManage ? listExpenseCategories() : Promise.resolve([]),
    listRecurringExpenses(month),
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
            <Card title="Yeni gider" id="yeni">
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

      <div className="flex flex-wrap items-start justify-between gap-2">
        <MonthNav path="/giderler" month={month} closed={closed} />
        <Link href={`/giderler/yillik?yil=${month.slice(0, 4)}`} className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline">
          Yıllık tablo →
        </Link>
      </div>

      <div className="flex flex-col gap-6">
        {recurring.length > 0 || canManage ? (
          <Card title="Gider kalemleri">
            <p className="mb-3 text-xs text-slate-500">
              Sürekli ödenen giderler. Kendiliğinden girilmez; ödeme yapılınca buradan o aya yazılır. Bir kalem bir aya bir kez
              yazılır.
            </p>
            {recurring.length === 0 ? <Empty>Kalem yok.</Empty> : null}
            <ul className="divide-y divide-slate-200 text-sm">
              {recurring.map((template) => {
                const monthly = template.frequency === "monthly";
                const day = `${month}-${String(template.day_of_month).padStart(2, "0")}`;
                return (
                  <li
                    key={template.id}
                    className={`flex flex-wrap items-center justify-between gap-2 py-2 ${template.is_active ? "" : "opacity-60"}`}
                  >
                    <span>
                      <span className="font-medium text-slate-900">{template.description}</span>
                      <KindTag kind={template.account_kind} show={seesUninvoiced} />
                      <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                        {monthly ? "Aylık tekrar" : "İhtiyaca göre"}
                      </span>
                      {template.is_active ? null : (
                        <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-600">Pasif</span>
                      )}
                      <span className="block text-xs text-slate-500">
                        {monthly ? `Her ayın ${template.day_of_month}. günü · ` : ""}
                        {template.accounts?.name} · {formatMoney(template.amount)}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      {template.posted ? (
                        <span className="text-xs text-emerald-700">Bu ay girildi</span>
                      ) : canManage && !closed && template.is_active ? (
                        <ActionForm action={createExpense} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="recurring_template_id" value={template.id} />
                          <input type="hidden" name="account_id" value={template.account_id} />
                          <input type="hidden" name="category_id" value={template.category_id ?? ""} />
                          <input type="hidden" name="description" value={template.description} />
                          {monthly ? (
                            <>
                              <input type="hidden" name="amount" value={String(template.amount)} />
                              <input type="hidden" name="vat_amount" value={String(template.vat_amount)} />
                              <input type="hidden" name="expense_date" value={day} />
                            </>
                          ) : (
                            <>
                              <input
                                name="amount"
                                inputMode="decimal"
                                required
                                defaultValue={String(template.amount).replace(".", ",")}
                                aria-label={`${template.description} tutarı`}
                                className="h-8 w-24 rounded border border-slate-300 px-2 text-xs"
                              />
                              <input
                                name="expense_date"
                                type="date"
                                required
                                defaultValue={today().startsWith(month) ? today() : day}
                                aria-label={`${template.description} tarihi`}
                                className="h-8 rounded border border-slate-300 px-2 text-xs"
                              />
                            </>
                          )}
                          <SubmitButton size="sm">Bu aya gir</SubmitButton>
                        </ActionForm>
                      ) : null}
                      {canManage ? (
                        <ActionForm action={saveRecurringExpense} className="flex items-center gap-1">
                          <input type="hidden" name="id" value={template.id} />
                          <input type="hidden" name="active" value={template.is_active ? "false" : "true"} />
                          <Button type="submit" name="intent" value="toggle" variant="ghost" size="sm">
                            {template.is_active ? "Pasife al" : "Etkinleştir"}
                          </Button>
                          <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                            Arşivle
                          </Button>
                        </ActionForm>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
            {canManage && accountOptions.length > 0 ? (
              <ActionForm action={saveRecurringExpense} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
                <Field id="r_description" name="description" label="Yeni kalem" required />
                <SelectField id="r_frequency" name="frequency" label="Tür" options={FREQUENCY_OPTIONS} defaultValue="monthly" />
                <SelectField id="r_category" name="category_id" label="Kategori" options={categories} placeholder="Kategorisiz" />
                <SelectField id="r_account" name="account_id" label="Kasa" options={accountOptions} placeholder="Seçin" required />
                <Field id="r_amount" name="amount" label="Tutar (KDV dahil)" inputMode="decimal" required />
                <Field id="r_vat" name="vat_amount" label="İçindeki KDV" inputMode="decimal" />
                <Field id="r_day" name="day_of_month" label="Ayın günü" inputMode="numeric" defaultValue={1} />
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        ) : null}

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
