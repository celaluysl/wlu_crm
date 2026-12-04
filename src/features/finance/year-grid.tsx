import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { KindTag } from "./month-nav";
import type { GridCell, GridRow, GridTone } from "./year-queries";

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

const TONE: Record<GridTone, string> = {
  paid: "bg-emerald-50 text-emerald-800",
  partial: "bg-amber-50 text-amber-800",
  overdue: "bg-rose-50 text-rose-800",
  pending: "text-slate-700",
  plain: "text-slate-800",
  missing: "bg-amber-50 text-amber-700",
};

// Kuruşsuz, kısa gösterim: tabloda 12 sütun sığsın diye.
const short = (amount: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(amount);

export function YearNav({ path, year, query = "" }: { path: string; year: number; query?: string }) {
  const linkClass = "rounded-md border border-slate-300 px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-50";
  return (
    <div className="flex items-center gap-2">
      <Link href={`${path}?yil=${year - 1}${query}`} className={linkClass} aria-label="Önceki yıl">
        ←
      </Link>
      <span className="min-w-14 text-center text-sm font-semibold text-slate-900">{year}</span>
      <Link href={`${path}?yil=${year + 1}${query}`} className={linkClass} aria-label="Sonraki yıl">
        →
      </Link>
    </div>
  );
}

// Para bölümündeki yıllık sayfalar arasında geçiş.
export function YearTabs({ current, year, showPayroll }: { current: string; year: number; showPayroll: boolean }) {
  const tabs = [
    { href: "/alacaklar/yillik", label: "Alacak ve tahsilat" },
    { href: "/giderler/yillik", label: "Giderler" },
    ...(showPayroll ? [{ href: "/maaslar/yillik", label: "Maaşlar" }] : []),
    { href: "/finans", label: "Finans raporu" },
  ];
  return (
    <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Yıllık tablolar">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={`${tab.href}?yil=${year}`}
          aria-current={tab.href === current ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${
            tab.href === current ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700 hover:bg-slate-50"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function Legend({ items }: { items: { tone: GridTone; label: string }[] }) {
  return (
    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className={`inline-block size-3 rounded-sm border border-slate-200 ${TONE[item.tone].split(" ")[0]}`} />
          {item.label}
        </span>
      ))}
    </p>
  );
}

// Satırda kayıt, sütunda 12 ay. Hücre o ayın sayfasına götürür.
export function YearGrid({
  rows,
  year,
  monthPath,
  firstColumn,
  showKind,
  noteLabel = "kalan",
  missingLabel = "girilmedi",
  currentMonth,
}: {
  rows: GridRow[];
  year: number;
  monthPath: string;
  firstColumn: string;
  showKind: boolean;
  noteLabel?: string;
  missingLabel?: string;
  currentMonth: string;
}) {
  const columnTotals = MONTHS.map((_, m) => rows.reduce((sum, row) => sum + (row.cells[m]?.amount ?? 0), 0));
  const grand = columnTotals.reduce((sum, value) => sum + value, 0);
  const monthKey = (m: number) => `${year}-${String(m + 1).padStart(2, "0")}`;
  const cellView = (cell: GridCell | null, m: number) => {
    if (!cell) return <span className="text-slate-300">—</span>;
    return (
      <Link
        href={`${monthPath}?ay=${monthKey(m)}`}
        className={`block rounded px-1.5 py-1 hover:ring-1 hover:ring-slate-400 ${TONE[cell.tone]}`}
      >
        {cell.tone === "missing" ? <span className="text-xs">{missingLabel}</span> : short(cell.amount)}
        {cell.note ? (
          <span className="block text-[11px] leading-tight opacity-80">
            {noteLabel} {short(Number(cell.note))}
          </span>
        ) : null}
      </Link>
    );
  };
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[72rem] border-collapse text-right text-sm tabular-nums">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
          <tr>
            <th className="sticky left-0 z-10 min-w-48 bg-slate-50 px-3 py-2 text-left font-medium">{firstColumn}</th>
            {MONTHS.map((label, m) => (
              <th key={label} className={`px-1.5 py-2 font-medium ${monthKey(m) === currentMonth ? "text-slate-900 underline" : ""}`}>
                {label}
              </th>
            ))}
            <th className="px-3 py-2 font-medium">Toplam</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-1.5 text-left font-normal">
                {row.href ? (
                  <Link href={row.href} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-900">{row.label}</span>
                )}
                {row.kind ? <KindTag kind={row.kind} show={showKind} /> : null}
                {row.sub ? <span className="block text-xs text-slate-500">{row.sub}</span> : null}
              </th>
              {row.cells.map((cell, m) => (
                <td key={m} className="px-1 py-1 align-top">
                  {cellView(cell, m)}
                </td>
              ))}
              <td className="px-3 py-1.5 font-medium text-slate-900">
                {short(row.cells.reduce((sum, cell) => sum + (cell?.amount ?? 0), 0))}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-300 bg-slate-50 font-semibold text-slate-900">
          <tr>
            <th scope="row" className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left">
              Toplam
            </th>
            {columnTotals.map((value, m) => (
              <td key={m} className="px-2.5 py-2">
                {value ? short(value) : "—"}
              </td>
            ))}
            <td className="px-3 py-2">{formatMoney(grand)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function Tiles({ items }: { items: { label: string; value: string; tone?: "good" | "bad" }[] }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">{item.label}</p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              item.tone === "bad" ? "text-rose-700" : item.tone === "good" ? "text-emerald-700" : "text-slate-900"
            }`}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
