import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Card, Empty } from "@/components/ui/card";
import { Tiles, YearNav, YearTabs } from "@/features/finance/year-grid";
import { getFinanceYear, yearParam, type FinanceMonth } from "@/features/finance/year-queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Finans raporu" };

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const KINDS = [
  { value: "all", label: "Birleşik" },
  { value: "invoiced", label: "Faturalı" },
  { value: "uninvoiced", label: "Faturasız" },
] as const;

type Column = { label: string; value: (m: FinanceMonth) => number; strong?: boolean; signed?: boolean };

function ReportTable({ months, columns, year }: { months: FinanceMonth[]; columns: Column[]; year: number }) {
  const cell = (value: number, column: Column) => (
    <td
      className={`px-3 py-1.5 ${column.strong ? "font-semibold" : ""} ${
        column.signed && value < 0 ? "text-rose-700" : column.signed && value > 0 ? "text-emerald-700" : ""
      }`}
    >
      {value === 0 ? "—" : formatMoney(value)}
    </td>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-right text-sm tabular-nums">
        <thead className="border-b border-slate-200 text-xs text-slate-600">
          <tr>
            <th className="py-2 pr-3 text-left font-medium">Ay</th>
            {columns.map((column) => (
              <th key={column.label} className="px-3 py-2 font-medium">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {months.map((month, index) => (
            <tr key={MONTHS[index]}>
              <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                <Link
                  href={`/kasa?ay=${year}-${String(index + 1).padStart(2, "0")}`}
                  className="text-slate-800 underline-offset-4 hover:underline"
                >
                  {MONTHS[index]}
                </Link>
              </th>
              {columns.map((column) => (
                <FragmentCell key={column.label}>{cell(column.value(month), column)}</FragmentCell>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-300 bg-slate-50 font-semibold">
          <tr>
            <th scope="row" className="py-2 pr-3 pl-2 text-left">
              {year}
            </th>
            {columns.map((column) => (
              <FragmentCell key={column.label}>
                {cell(
                  months.reduce((sum, month) => sum + column.value(month), 0),
                  column,
                )}
              </FragmentCell>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function FragmentCell({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export default async function FinanceReportPage({ searchParams }: { searchParams: Promise<{ yil?: string; tur?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Finans raporu" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const params = await searchParams;
  const day = today();
  const year = yearParam(params.yil, day);
  const seesUninvoiced = can(user, "finance.uninvoiced");
  // Kârlılık, maaşlar ve faturasız kayıtlar görülmeden doğru hesaplanamaz.
  const seesProfit = seesUninvoiced && can(user, "payroll.view");
  const kind = seesUninvoiced ? (KINDS.find((k) => k.value === params.tur)?.value ?? "all") : "invoiced";
  const months = await getFinanceYear(year, kind);
  const total = (pick: (m: FinanceMonth) => number) => months.reduce((sum, m) => sum + pick(m), 0);
  const profit = total((m) => m.profit);

  return (
    <>
      <PageHeader
        title="Finans raporu"
        description="Yılın ay ay kârlılığı ve nakit akışı. Kâr, ay kapanışıyla aynı biçimde hesaplanır: kasaya giren para esas alınır."
      />
      <YearTabs current="/finans" year={year} showPayroll={can(user, "payroll.view")} />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <YearNav path="/finans" year={year} query={kind === "all" ? "" : `&tur=${kind}`} />
        {seesUninvoiced ? (
          <div className="flex gap-1.5">
            {KINDS.map((option) => (
              <Link
                key={option.value}
                href={`/finans?yil=${year}${option.value === "all" ? "" : `&tur=${option.value}`}`}
                aria-current={option.value === kind ? "true" : undefined}
                className={`rounded-md px-2.5 py-1 text-sm ${
                  option.value === kind ? "bg-slate-200 font-medium text-slate-900" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {option.label}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <Tiles
        items={[
          { label: "Kesilen alacak", value: formatMoney(total((m) => m.billed)) },
          { label: "Kasaya giren", value: formatMoney(total((m) => m.cashIn)), tone: "good" },
          { label: "Kasadan çıkan", value: formatMoney(total((m) => m.cashOut)) },
          ...(seesProfit ? [{ label: "Net kâr", value: formatMoney(profit), tone: profit < 0 ? ("bad" as const) : ("good" as const) }] : []),
        ]}
      />

      <div className="flex flex-col gap-6">
        {seesProfit ? (
          <Card title="Aylık kârlılık">
            <ReportTable
              year={year}
              months={months}
              columns={[
                { label: "Tahsilat", value: (m) => m.collected },
                { label: "Diğer gelir", value: (m) => m.otherIncome },
                { label: "Gider", value: (m) => m.expenses },
                { label: "Tedarikçi", value: (m) => m.vendors },
                { label: "Maaş", value: (m) => m.payroll },
                { label: "Net kâr", value: (m) => m.profit, strong: true, signed: true },
              ]}
            />
            <p className="mt-3 text-xs text-slate-500">
              Tahsilat ve gider kasaya girdiği ya da çıktığı ayda, maaş ve tedarikçi hakedişi ait olduğu ayda sayılır.
            </p>
          </Card>
        ) : null}
        <Card title="Aylık nakit akışı">
          <ReportTable
            year={year}
            months={months}
            columns={[
              { label: "Kesilen alacak", value: (m) => m.billed },
              { label: "Giren", value: (m) => m.cashIn },
              { label: "Çıkan", value: (m) => m.cashOut },
              { label: "Net", value: (m) => m.cashIn - m.cashOut, strong: true, signed: true },
            ]}
          />
          <p className="mt-3 text-xs text-slate-500">
            Giren: tahsilat, hizmet dışı gelir ve açılış. Çıkan: gider, tedarikçi ödemesi, maaş ve kâr payı ödemesi. Kasalar
            arası transfer sayılmaz.
            {seesProfit ? "" : " Yalnızca görme izniniz olan kayıtlar toplanır."}
          </p>
        </Card>
      </div>
    </>
  );
}
