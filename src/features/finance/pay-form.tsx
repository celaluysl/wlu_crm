import { ActionForm, type ActionState } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";

type Option = { value: string; label: string };

// Borç satırındaki küçük ödeme formu: kasa, tarih, tutar.
export function PayForm({
  action,
  hidden,
  accounts,
  defaultAmount,
  date,
  label,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  hidden: Record<string, string>;
  accounts: Option[];
  defaultAmount: number;
  date: string;
  label: string;
}) {
  const inputClass = "h-8 rounded border border-slate-300 bg-white px-2 text-xs";
  return (
    <ActionForm action={action} className="flex flex-wrap items-center justify-end gap-1.5">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <select name="account_id" required aria-label={`${label}: kasa`} className={inputClass} defaultValue="">
        <option value="">Kasa</option>
        {accounts.map((account) => (
          <option key={account.value} value={account.value}>
            {account.label}
          </option>
        ))}
      </select>
      <input name="payment_date" type="date" required defaultValue={date} aria-label={`${label}: tarih`} className={inputClass} />
      <input
        name="amount"
        inputMode="decimal"
        required
        defaultValue={String(defaultAmount).replace(".", ",")}
        aria-label={`${label}: tutar`}
        className={`${inputClass} w-24 text-right`}
      />
      <SubmitButton size="sm">Öde</SubmitButton>
    </ActionForm>
  );
}
