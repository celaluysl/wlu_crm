import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createAccount, createTransfer, setAccountActive, setAccountTarget } from "@/features/finance/actions";
import { ACCOUNT_TYPES, ENTRY_TYPES, KIND_OPTIONS, monthParam } from "@/features/finance/labels";
import { KindTag, MonthNav } from "@/features/finance/month-nav";
import { isMonthClosed, listAccounts, listLedger, listTransfers } from "@/features/finance/queries";
import { VoidForm } from "@/features/finance/void-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Kasa" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Kasa" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const month = monthParam((await searchParams).ay, today());
  const canManage = can(user, "accounts.manage");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const [accounts, ledger, transfers, closed] = await Promise.all([
    listAccounts(),
    listLedger(month),
    listTransfers(month),
    isMonthClosed(month),
  ]);
  const active = accounts.filter((a) => a.is_active);
  const accountOptions = active.map((a) => ({
    value: a.id,
    label: seesUninvoiced && a.account_kind === "uninvoiced" ? `${a.name} (faturasız)` : a.name,
  }));
  const total = (kind: string) => accounts.filter((a) => a.account_kind === kind).reduce((sum, a) => sum + a.balance, 0);

  return (
    <>
      <PageHeader title="Kasa" description="Bakiye, kasa defterindeki satırların toplamıdır." />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {accounts.map((account) => (
          <div key={account.id} className={`rounded-lg border border-slate-200 p-4 ${account.is_active ? "" : "opacity-60"}`}>
            <p className="text-sm text-slate-600">
              {account.name}
              <KindTag kind={account.account_kind} show={seesUninvoiced} />
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(account.balance)}</p>
            <p className="text-xs text-slate-500">
              {ACCOUNT_TYPES.find((t) => t.value === account.kind)?.label}
              {account.is_active ? "" : " · kapalı"}
            </p>
            {account.target_balance !== null ? (
              <p className={`mt-1 text-xs ${account.balance < account.target_balance ? "text-amber-700" : "text-emerald-700"}`}>
                Hedef {formatMoney(account.target_balance)}
                {account.balance < account.target_balance
                  ? ` · ${formatMoney(account.target_balance - account.balance)} eksik`
                  : " · tamam"}
              </p>
            ) : null}
            {canManage ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-900">
                  {account.target_balance === null ? "Hedef belirle" : "Hedefi değiştir"}
                </summary>
                <ActionForm action={setAccountTarget} className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <input type="hidden" name="id" value={account.id} />
                  <input
                    name="target_balance"
                    inputMode="decimal"
                    defaultValue={account.target_balance ?? ""}
                    placeholder="Tutar"
                    aria-label={`${account.name} kasa hedefi`}
                    className="h-8 w-28 rounded border border-slate-300 px-2 text-xs"
                  />
                  <SubmitButton variant="secondary" size="sm">
                    Kaydet
                  </SubmitButton>
                </ActionForm>
                <p className="mt-1 text-xs text-slate-500">Boş kaydederseniz hedef kalkar.</p>
              </details>
            ) : null}
            {canManage ? (
              <ActionForm action={setAccountActive} className="mt-2">
                <input type="hidden" name="id" value={account.id} />
                <input type="hidden" name="active" value={account.is_active ? "false" : "true"} />
                <button type="submit" className="text-xs text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline">
                  {account.is_active ? "Kullanıma kapat" : "Yeniden aç"}
                </button>
              </ActionForm>
            ) : null}
          </div>
        ))}
        {accounts.length === 0 ? <Empty>Henüz kasa açılmamış.</Empty> : null}
      </div>
      {accounts.length > 0 ? (
        <p className="mb-6 text-sm text-slate-700">
          Faturalı toplam: <span className="font-semibold tabular-nums">{formatMoney(total("invoiced"))}</span>
          {seesUninvoiced ? (
            <>
              {" · "}Faturasız toplam: <span className="font-semibold tabular-nums">{formatMoney(total("uninvoiced"))}</span>
              {" · "}Birleşik: <span className="font-semibold tabular-nums">{formatMoney(total("invoiced") + total("uninvoiced"))}</span>
            </>
          ) : null}
        </p>
      ) : null}

      {canManage ? (
        <div className="mb-6 grid gap-6 xl:grid-cols-2">
          <Card title="Yeni kasa">
            <ActionForm action={createAccount} className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="name" label="Kasa adı" required />
                <SelectField id="kind" label="Tür" options={ACCOUNT_TYPES} defaultValue="bank" />
                {seesUninvoiced ? (
                  <SelectField id="account_kind" label="Hesap türü" options={KIND_OPTIONS} defaultValue="invoiced" />
                ) : null}
              </div>
              <Field
                id="target_balance"
                label="Kasa hedefi (isteğe bağlı)"
                inputMode="decimal"
                hint="Kasada sabit tutulacak tutar. Ay kapanışı önce kasayı bu tutara tamamlar, kalan kârı ortaklara böler."
              />
              <p className="text-xs text-slate-500">Hesap türü sonradan değiştirilemez.</p>
              <div>
                <SubmitButton size="sm">Kasa aç</SubmitButton>
              </div>
            </ActionForm>
          </Card>
          <Card title="Kasalar arası transfer">
            <ActionForm action={createTransfer} className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField id="from_account_id" label="Çıkan kasa" options={accountOptions} placeholder="Seçin" required />
                <SelectField id="to_account_id" label="Giren kasa" options={accountOptions} placeholder="Seçin" required />
                <Field id="transfer_date" label="Tarih" type="date" defaultValue={today()} required />
                <Field id="amount" label="Tutar" inputMode="decimal" required />
                <div className="sm:col-span-2">
                  <Field id="description" label="Açıklama" />
                </div>
              </div>
              <div>
                <SubmitButton size="sm">Transfer yap</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </div>
      ) : null}

      <MonthNav path="/kasa" month={month} closed={closed} />

      {transfers.length > 0 ? (
        <div className="mb-6">
          <Card title="Ayın transferleri">
            <ul className="divide-y divide-slate-200 text-sm">
              {transfers.map((transfer) => (
                <li key={transfer.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${transfer.voided_at ? "text-slate-400 line-through" : ""}`}>
                  <span>
                    {formatDate(transfer.transfer_date)} · {transfer.from?.name} → {transfer.to?.name}
                    {transfer.description ? ` · ${transfer.description}` : ""}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{formatMoney(transfer.amount)}</span>
                    {canManage && !transfer.voided_at ? <VoidForm table="transfers" id={transfer.id} label="Transfer" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      <Card title={`Kasa defteri (${ledger.length} satır)`}>
        {ledger.length === 0 ? (
          <Empty>Bu ay defterde satır yok.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2 pr-3 font-medium">Tarih</th>
                  <th className="py-2 pr-3 font-medium">Kasa</th>
                  <th className="py-2 pr-3 font-medium">Tür</th>
                  <th className="py-2 pr-3 font-medium">Açıklama</th>
                  <th className="py-2 text-right font-medium">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2 pr-3 text-slate-700">{formatDate(entry.entry_date)}</td>
                    <td className="py-2 pr-3 text-slate-700">
                      {entry.accounts?.name}
                      <KindTag kind={entry.account_kind} show={seesUninvoiced} />
                    </td>
                    <td className="py-2 pr-3 text-slate-700">
                      {ENTRY_TYPES[entry.entry_type] ?? entry.entry_type}
                      {entry.reverses_id ? " (ters)" : ""}
                    </td>
                    <td className="py-2 pr-3 text-slate-700">{entry.description ?? "—"}</td>
                    <td className={`py-2 text-right tabular-nums ${entry.amount < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {formatMoney(entry.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
