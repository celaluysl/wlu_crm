import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Empty } from "@/components/ui/card";
import { Legend, Tiles, YearGrid, YearNav, YearTabs } from "@/features/finance/year-grid";
import { getExpenseYear, yearParam } from "@/features/finance/year-queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Giderler · yıllık" };

export default async function ExpenseYearPage({ searchParams }: { searchParams: Promise<{ yil?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Giderler" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const day = today();
  const year = yearParam((await searchParams).yil, day);
  const { rows, total } = await getExpenseYear(year, day);
  const month = Number(day.slice(5, 7)) - 1;
  const thisMonth = Number(day.slice(0, 4)) === year ? rows.reduce((sum, row) => sum + (row.cells[month]?.amount ?? 0), 0) : null;
  const missing = rows.reduce((count, row) => count + row.cells.filter((cell) => cell?.tone === "missing").length, 0);
  return (
    <>
      <PageHeader
        title="Giderler"
        description="Satırda gider kalemi, sütunda ay. Kaleme bağlı olmayan giderler kategorisiyle toplanır. Hücreye tıklayınca o ayın giderleri açılır."
      />
      <YearTabs current="/giderler/yillik" year={year} showPayroll={can(user, "payroll.view")} />
      <div className="mb-4">
        <YearNav path="/giderler/yillik" year={year} />
      </div>
      <Tiles
        items={[
          { label: `${year} toplam gider`, value: formatMoney(total) },
          ...(thisMonth === null ? [] : [{ label: "Bu ay", value: formatMoney(thisMonth) }]),
          { label: "Girilmemiş aylık kalem", value: String(missing), tone: missing > 0 ? ("bad" as const) : undefined },
        ]}
      />
      {rows.length === 0 ? (
        <Empty>{year} yılı için gider ya da gider kalemi yok.</Empty>
      ) : (
        <>
          <YearGrid
            rows={rows}
            year={year}
            monthPath="/giderler"
            firstColumn="Gider kalemi"
            showKind={can(user, "finance.uninvoiced")}
            currentMonth={day.slice(0, 7)}
          />
          <Legend items={[{ tone: "missing", label: "Aylık kalem o aya girilmedi" }]} />
        </>
      )}
    </>
  );
}
