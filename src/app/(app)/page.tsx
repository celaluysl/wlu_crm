import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Card, Empty } from "@/components/ui/card";
import { KindTag } from "@/features/finance/month-nav";
import { listAccounts, listReceivables } from "@/features/finance/queries";
import { getFinanceYear } from "@/features/finance/year-queries";
import { TASK_PRIORITY, TASK_STATUS } from "@/features/tasks/labels";
import { listTasks } from "@/features/tasks/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Pano" };

export default async function DashboardPage() {
  const user = await requireUser();
  const seesMoney = can(user, "finance.view");
  const seesUninvoiced = can(user, "finance.uninvoiced");
  const day = today();
  const seesProfit = seesUninvoiced && can(user, "payroll.view");
  const [tasks, accounts, receivables, financeYear] = await Promise.all([
    listTasks(),
    seesMoney ? listAccounts() : Promise.resolve([]),
    seesMoney ? listReceivables(day.slice(0, 7)) : Promise.resolve([]),
    seesMoney ? getFinanceYear(Number(day.slice(0, 4)), seesUninvoiced ? "all" : "invoiced") : Promise.resolve(null),
  ]);
  const thisMonth = financeYear ? financeYear[Number(day.slice(5, 7)) - 1] : null;
  const mine = tasks
    .filter((t) => t.status !== "done" && (t.createdBy === user.id || t.assignees.some((a) => a.id === user.id)))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const overdueTasks = mine.filter((t) => t.dueDate !== null && t.dueDate < day).length;
  const weekEnd = new Date(Date.parse(day) + 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dueToday = mine.filter((t) => t.dueDate === day).length;
  const dueThisWeek = mine.filter((t) => t.dueDate !== null && t.dueDate >= day && t.dueDate <= weekEnd).length;
  const open = receivables.filter((r) => r.status !== "paid" && r.status !== "cancelled");
  const overdue = open.filter((r) => r.status === "overdue");
  const sum = (rows: typeof open) => rows.reduce((total, row) => total + row.remaining, 0);
  const activeAccounts = accounts.filter((a) => a.is_active);

  return (
    <>
      <PageHeader title={`Hoş geldin${user.fullName ? `, ${user.fullName}` : ""}`} description={formatDate(day)} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Gecikmiş görev", value: String(overdueTasks), alert: overdueTasks > 0 },
          { label: "Bugün teslim", value: String(dueToday), alert: false },
          { label: "Bu hafta", value: String(dueThisWeek), alert: false },
          seesMoney
            ? { label: "Vadesi geçmiş alacak", value: formatMoney(sum(overdue)), alert: overdue.length > 0 }
            : { label: "Açık görev", value: String(mine.length), alert: false },
        ].map((tile) => (
          <div key={tile.label} className="rounded-lg border border-slate-200 px-4 py-3">
            <p className="text-xs text-slate-500">{tile.label}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${tile.alert ? "text-rose-700" : "text-slate-900"}`}>{tile.value}</p>
          </div>
        ))}
      </div>
      {thisMonth ? (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { label: "Bu ay kesilen alacak", value: thisMonth.billed, href: "/alacaklar" },
            { label: "Bu ay tahsilat", value: thisMonth.collected, href: "/tahsilatlar" },
            { label: "Bekleyen tahsilat", value: sum(open), href: "/alacaklar" },
            { label: "Bu ay tedarikçi maliyeti", value: thisMonth.vendors, href: "/tedarikciler" },
            ...(seesProfit ? [{ label: "Bu ay tahmini kâr", value: thisMonth.profit, href: "/finans" }] : []),
          ].map((tile) => (
            <Link key={tile.label} href={tile.href} className="rounded-lg border border-slate-200 px-4 py-3 hover:bg-slate-50">
              <p className="text-xs text-slate-500">{tile.label}</p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${tile.value < 0 ? "text-rose-700" : "text-slate-900"}`}>
                {formatMoney(tile.value)}
              </p>
            </Link>
          ))}
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`Açık görevlerim (${mine.length})${overdueTasks > 0 ? ` · ${overdueTasks} gecikmiş` : ""}`}
          aside={
            <Link href="/gorevler" className="text-xs text-slate-500 hover:text-slate-900">
              Hepsi →
            </Link>
          }
        >
          {mine.length === 0 ? <Empty>Açık görevin yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {mine.slice(0, 8).map((task) => (
              <li key={task.id}>
                <Link href={`/gorevler/${task.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50">
                  <span>
                    <span className="font-medium text-slate-900">{task.title}</span>
                    {task.client ? <span className="block text-xs text-slate-500">{task.client}</span> : null}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs">
                    {task.priority === "high" || task.priority === "urgent" ? (
                      <Badge className={TASK_PRIORITY[task.priority].className}>{TASK_PRIORITY[task.priority].label}</Badge>
                    ) : null}
                    <Badge className={TASK_STATUS[task.status]?.className}>{TASK_STATUS[task.status]?.label}</Badge>
                    {task.dueDate ? (
                      <span className={task.dueDate < day ? "font-medium text-rose-700" : "text-slate-500"}>{formatDate(task.dueDate)}</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {seesMoney ? (
          <>
            <Card
              title={`Açık alacaklar · ${formatMoney(sum(open))}`}
              aside={
                <Link href="/alacaklar" className="text-xs text-slate-500 hover:text-slate-900">
                  Hepsi →
                </Link>
              }
            >
              <p className="mb-2 text-sm text-slate-700">
                Vadesi geçmiş: <span className={overdue.length > 0 ? "font-semibold text-rose-700" : ""}>{formatMoney(sum(overdue))}</span> (
                {overdue.length} kayıt)
              </p>
              {overdue.length === 0 ? <Empty>Vadesi geçmiş alacak yok.</Empty> : null}
              <ul className="divide-y divide-slate-200 text-sm">
                {overdue.slice(0, 6).map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-slate-800">
                      {row.client}
                      <KindTag kind={row.accountKind} show={seesUninvoiced} />
                      <span className="ml-2 text-xs text-slate-500">vade {formatDate(row.dueDate)}</span>
                    </span>
                    <span className="tabular-nums">{formatMoney(row.remaining)}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card
              title={`Kasalar · ${formatMoney(activeAccounts.reduce((total, a) => total + a.balance, 0))}`}
              aside={
                <Link href="/kasa" className="text-xs text-slate-500 hover:text-slate-900">
                  Kasa →
                </Link>
              }
            >
              {activeAccounts.length === 0 ? <Empty>Henüz kasa açılmamış.</Empty> : null}
              <ul className="divide-y divide-slate-200 text-sm">
                {activeAccounts.map((account) => (
                  <li key={account.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="text-slate-800">
                      {account.name}
                      <KindTag kind={account.account_kind} show={seesUninvoiced} />
                    </span>
                    <span className="tabular-nums">{formatMoney(account.balance)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        ) : null}
      </div>
    </>
  );
}
