import Link from "next/link";

export type SummaryItem = { label: string; value: string; tone?: "bad" | "warn" | "good"; href?: string };

const TONE = { bad: "text-rose-700", warn: "text-amber-700", good: "text-emerald-700" };

// Liste sayfalarının üstündeki özet şeridi: sayılar ve dikkat isteyen durumlar.
export function SummaryStrip({ items }: { items: SummaryItem[] }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => {
        const body = (
          <>
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${item.tone ? TONE[item.tone] : "text-slate-900"}`}>{item.value}</p>
          </>
        );
        const box = "rounded-lg border border-slate-200 px-4 py-3";
        return item.href ? (
          <Link key={item.label} href={item.href} className={`${box} hover:bg-slate-50`}>
            {body}
          </Link>
        ) : (
          <div key={item.label} className={box}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
