import Link from "next/link";
import { monthLabel, shiftMonth } from "./labels";

// Ay seçici: önceki ve sonraki aya geçiş.
export function MonthNav({ path, month, closed }: { path: string; month: string; closed?: boolean }) {
  const linkClass = "rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Link href={`${path}?ay=${shiftMonth(month, -1)}`} className={linkClass} aria-label="Önceki ay">
        ←
      </Link>
      <span className="min-w-32 text-center text-sm font-semibold text-slate-900">{monthLabel(month)}</span>
      <Link href={`${path}?ay=${shiftMonth(month, 1)}`} className={linkClass} aria-label="Sonraki ay">
        →
      </Link>
      {closed ? <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs font-medium text-white">Ay kapalı</span> : null}
    </div>
  );
}

export function KindTag({ kind, show }: { kind: string; show: boolean }) {
  if (!show || kind !== "uninvoiced") return null;
  return <span className="ml-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-800">Faturasız</span>;
}
