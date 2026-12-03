import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  cancelPayable,
  createVendorAccrual,
  generateVendorAccruals,
  payVendorAccrual,
  saveVendor,
  saveVendorAssignment,
} from "@/features/finance/actions";
import { KIND_OPTIONS, monthLabel, monthParam, RECEIVABLE_STATUS } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import { PayForm } from "@/features/finance/pay-form";
import {
  isMonthClosed,
  listAccounts,
  listVendorAccruals,
  listVendorPayments,
  listVendors,
} from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Tedarikçiler" };

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Tedarikçiler" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "finance.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const [vendors, accruals, payments, closed, accounts] = await Promise.all([
    listVendors(),
    listVendorAccruals(month),
    listVendorPayments(month),
    isMonthClosed(month),
    canManage ? listAccounts() : Promise.resolve([]),
  ]);
  const accountsOf = (kind: string) =>
    accounts.filter((a) => a.is_active && a.account_kind === kind).map((a) => ({ value: a.id, label: a.name }));
  const open = accruals.filter((a) => a.status !== "cancelled").reduce((sum, a) => sum + a.remaining, 0);

  return (
    <>
      <PageHeader title="Tedarikçiler" description="Dışarıdan alınan işler: aylık hakediş ve ödemeler." />
      <MonthNav path="/tedarikciler" month={month} closed={closed} />

      <div className="flex flex-col gap-6">
        <Card title={`Hakedişler · açık borç ${formatMoney(open)}`}>
          {canManage && !closed ? (
            <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-slate-200 pb-4">
              <ActionForm action={generateVendorAccruals}>
                <input type="hidden" name="month" value={month} />
                <SubmitButton size="sm">{monthLabel(month)} hakedişlerini üret</SubmitButton>
              </ActionForm>
              <ActionForm action={createVendorAccrual} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="month" value={month} />
                <SelectField
                  id="accrual_vendor"
                  name="vendor_id"
                  label="Elle hakediş"
                  options={vendors.map((v) => ({ value: v.id, label: v.name }))}
                  placeholder="Tedarikçi"
                  required
                />
                <Field id="accrual_amount" name="amount" label="Tutar" inputMode="decimal" required />
                <Field id="accrual_description" name="description" label="Açıklama" />
                {seesUninvoiced ? (
                  <SelectField id="accrual_kind" name="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" />
                ) : null}
                <SubmitButton variant="secondary" size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            </div>
          ) : null}
          {accruals.length === 0 ? (
            <Empty>Bu ay için hakediş yok.</Empty>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {accruals.map((accrual) => {
                const status = RECEIVABLE_STATUS[accrual.status] ?? RECEIVABLE_STATUS.pending;
                return (
                  <li key={accrual.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-slate-900">{accrual.vendors?.name}</span>
                      <KindTag kind={accrual.account_kind} show={seesUninvoiced} />
                      <Badge className={`ml-2 ${status.className}`}>{status.label}</Badge>
                      <span className="block text-xs text-slate-500">
                        {accrual.description ?? "—"} · {formatMoney(accrual.amount)}
                        {accrual.paid > 0 ? ` · ödenen ${formatMoney(accrual.paid)}` : ""}
                      </span>
                    </span>
                    {canManage && accrual.remaining > 0 && accrual.status !== "cancelled" ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <PayForm
                          action={payVendorAccrual}
                          hidden={{ accrual_id: accrual.id, vendor_id: accrual.vendor_id }}
                          accounts={accountsOf(accrual.account_kind)}
                          defaultAmount={accrual.remaining}
                          date={today()}
                          label={accrual.vendors?.name ?? "Tedarikçi"}
                        />
                        {accrual.paid === 0 ? (
                          <ActionForm action={cancelPayable}>
                            <input type="hidden" name="table" value="vendor_accruals" />
                            <input type="hidden" name="id" value={accrual.id} />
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

        {payments.length > 0 ? (
          <Card title="Ayın ödemeleri">
            <ul className="divide-y divide-slate-200 text-sm">
              {payments.map((payment) => (
                <li key={payment.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${payment.voided_at ? "text-slate-400" : ""}`}>
                  <span>
                    {formatDate(payment.payment_date)} · {payment.vendors?.name} · {payment.accounts?.name}
                    <KindTag kind={payment.account_kind} show={seesUninvoiced} />
                    {payment.voided_at ? ` · iptal: ${payment.void_reason ?? ""}` : ""}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={`tabular-nums ${payment.voided_at ? "line-through" : ""}`}>{formatMoney(payment.amount)}</span>
                    {canManage && !payment.voided_at ? <VoidForm table="vendor_payments" id={payment.id} label="Ödeme" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card title={`Tedarikçiler (${vendors.length})`}>
          {vendors.length === 0 ? <Empty>Henüz tedarikçi yok.</Empty> : null}
          <ul className="flex flex-col gap-4">
            {vendors.map((vendor) => (
              <li key={vendor.id} className="rounded-md border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    {vendor.name}
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {[vendor.phone, vendor.email, vendor.iban].filter(Boolean).join(" · ")}
                    </span>
                  </p>
                  {canManage ? (
                    <ActionForm action={saveVendor}>
                      <input type="hidden" name="id" value={vendor.id} />
                      <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                        Arşivle
                      </Button>
                    </ActionForm>
                  ) : null}
                </div>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                  {vendor.assignments.map((assignment) => (
                    <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                      <span>
                        {assignment.description ?? "Aylık iş"} · {formatMoney(assignment.amount)} / ay
                        <KindTag kind={assignment.account_kind} show={seesUninvoiced} />
                        <span className="ml-2 text-xs text-slate-500">
                          {formatDate(assignment.start_date)} – {assignment.end_date ? formatDate(assignment.end_date) : "sürüyor"}
                        </span>
                      </span>
                      {canManage && !assignment.end_date ? (
                        <ActionForm action={saveVendorAssignment} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={assignment.id} />
                          <input name="end_date" type="date" required defaultValue={today()} aria-label="Bitiş tarihi" className="h-8 rounded border border-slate-300 px-2 text-xs" />
                          <SubmitButton variant="ghost" size="sm">
                            Bitir
                          </SubmitButton>
                        </ActionForm>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {canManage ? (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-900">Aylık iş ekle</summary>
                    <ActionForm action={saveVendorAssignment} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="vendor_id" value={vendor.id} />
                      <Field id={`a-desc-${vendor.id}`} name="description" label="İş" />
                      <Field id={`a-amount-${vendor.id}`} name="amount" label="Aylık tutar" inputMode="decimal" required />
                      <Field id={`a-start-${vendor.id}`} name="start_date" label="Başlangıç" type="date" defaultValue={today()} required />
                      {seesUninvoiced ? (
                        <SelectField id={`a-kind-${vendor.id}`} name="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" />
                      ) : null}
                      <SubmitButton size="sm" className="mb-1">
                        Ekle
                      </SubmitButton>
                    </ActionForm>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
          {canManage ? (
            <ActionForm action={saveVendor} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
              <Field id="vendor_name" name="name" label="Yeni tedarikçi" required />
              <Field id="vendor_phone" name="phone" label="Telefon" />
              <Field id="vendor_email" name="email" label="E-posta" type="email" />
              <Field id="vendor_iban" name="iban" label="IBAN" />
              <SubmitButton size="sm" className="mb-1">
                Ekle
              </SubmitButton>
            </ActionForm>
          ) : null}
        </Card>
      </div>
    </>
  );
}
