import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Card, Empty } from "@/components/ui/card";
import { monthLabel, monthParam } from "@/features/finance/labels";
import { MonthNav } from "@/features/finance/month-nav";
import { formatMinutes } from "@/features/tasks/labels";
import { listTimeEntries } from "@/features/tasks/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, today } from "@/lib/format";

export const metadata: Metadata = { title: "Süreler" };

function totalsBy<T>(rows: T[], key: (row: T) => string, minutes: (row: T) => number) {
  const map = new Map<string, number>();
  for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + minutes(row));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function Totals({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <Card title={title}>
      {rows.length === 0 ? <Empty>Kayıt yok.</Empty> : null}
      <ul className="divide-y divide-slate-200 text-sm">
        {rows.map(([name, minutes]) => (
          <li key={name} className="flex items-center justify-between gap-2 py-1.5">
            <span className="text-slate-800">{name}</span>
            <span className="tabular-nums text-slate-700">{formatMinutes(minutes)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function TimePage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  const user = await requireUser();
  const month = monthParam((await searchParams).ay, today());
  const entries = await listTimeEntries(month);
  const seesAll = can(user, "tasks.view");
  const total = entries.reduce((sum, e) => sum + e.minutes, 0);
  const byPerson = totalsBy(entries, (e) => e.person, (e) => e.minutes);
  const byClient = totalsBy(entries, (e) => e.client, (e) => e.minutes);

  return (
    <>
      <PageHeader
        title="Süreler"
        description={
          seesAll
            ? "Ekibin görevlere yazdığı çalışma süreleri. Süre, görev sayfasından yazılır."
            : "Görevlere yazdığın çalışma süreleri. Süre, görev sayfasından yazılır."
        }
      />
      <MonthNav path="/sureler" month={month} />
      <div className="flex flex-col gap-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {seesAll ? <Totals title={`Kişiye göre · ${formatMinutes(total)}`} rows={byPerson} /> : null}
          <Totals title={seesAll ? "Müşteriye göre" : `Müşteriye göre · ${formatMinutes(total)}`} rows={byClient} />
        </div>
        <Card title={`${monthLabel(month)} kayıtları (${entries.length})`}>
          {entries.length === 0 ? <Empty>Bu ay süre yazılmamış.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="text-slate-900">
                    {formatDate(entry.date)} · {entry.person}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {[entry.client, entry.service, entry.notes].filter(Boolean).join(" · ")}
                    {entry.taskId ? (
                      <>
                        {" · "}
                        <Link href={`/gorevler/${entry.taskId}`} className="underline underline-offset-4 hover:text-slate-900">
                          {entry.task ?? "Görev"}
                        </Link>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="tabular-nums text-slate-700">{formatMinutes(entry.minutes)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
