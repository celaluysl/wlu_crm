import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { voidRecord } from "./actions";

// İptal: neden zorunludur; deftere ters satır düşer.
export function VoidForm({ table, id, label }: { table: string; id: string; label: string }) {
  return (
    <details className="text-right">
      <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-900">İptal</summary>
      <ActionForm action={voidRecord} className="mt-1 flex flex-wrap items-center justify-end gap-1.5">
        <input type="hidden" name="table" value={table} />
        <input type="hidden" name="id" value={id} />
        <input
          name="void_reason"
          required
          placeholder="İptal nedeni"
          aria-label={`${label} iptal nedeni`}
          className="h-8 w-40 rounded border border-slate-300 px-2 text-xs"
        />
        <SubmitButton variant="secondary" size="sm">
          İptal et
        </SubmitButton>
      </ActionForm>
    </details>
  );
}
