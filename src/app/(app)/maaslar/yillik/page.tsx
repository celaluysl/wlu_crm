import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Empty } from "@/components/ui/card";
import { Legend, Tiles, YearGrid, YearNav, YearTabs } from "@/features/finance/year-grid";
import { getPayrollYear, yearParam } from "@/features/finance/year-queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Maaşlar · yıllık" };

export default async function PayrollYearPage({ searchParams }: { searchParams: Promise<{ yil?: string }> }) {
  const user = await requireUser();
  if (!can(user, "payroll.view")) {
    return (
      <>
        <PageHeader title="Maaşlar" />
        <Empty>Bu bölümü görmek için maaşları görme izni gerekir.</Empty>
      </>
    );
  }
  const day = today();
  const year = yearParam((await searchParams).yil, day);
  const { rows, totals } = await getPayrollYear(year);
  return (
    <>
      <PageHeader title="Maaşlar" description="Satırda kişi, sütunda ay. Hücreye tıklayınca o ayın maaşları açılır." />
      <YearTabs current="/maaslar/yillik" year={year} showPayroll />
      <div className="mb-4">
        <YearNav path="/maaslar/yillik" year={year} />
      </div>
      <Tiles
        items={[
          { label: `${year} maaş toplamı`, value: formatMoney(totals.amount) },
          { label: "Ödenen", value: formatMoney(totals.paid), tone: "good" },
          { label: "Kalan", value: formatMoney(totals.remaining), tone: totals.remaining > 0 ? "bad" : undefined },
        ]}
      />
      {rows.length === 0 ? (
        <Empty>{year} yılı için maaş kaydı yok. Maaş borçları Maaşlar sayfasından üretilir.</Empty>
      ) : (
        <>
          <YearGrid
            rows={rows}
            year={year}
            monthPath="/maaslar"
            firstColumn="Kişi"
            showKind={can(user, "finance.uninvoiced")}
            currentMonth={day.slice(0, 7)}
          />
          <Legend
            items={[
              { tone: "paid", label: "Ödendi" },
              { tone: "partial", label: "Kısmen ödendi" },
              { tone: "pending", label: "Bekliyor" },
            ]}
          />
        </>
      )}
    </>
  );
}
