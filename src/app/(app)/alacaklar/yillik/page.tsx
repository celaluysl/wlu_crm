import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Empty } from "@/components/ui/card";
import { Legend, Tiles, YearGrid, YearNav, YearTabs } from "@/features/finance/year-grid";
import { getReceivableYear, yearParam } from "@/features/finance/year-queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatMoney, today } from "@/lib/format";

export const metadata: Metadata = { title: "Alacak ve tahsilat · yıllık" };

export default async function ReceivableYearPage({ searchParams }: { searchParams: Promise<{ yil?: string }> }) {
  const user = await requireUser();
  if (!can(user, "finance.view")) {
    return (
      <>
        <PageHeader title="Alacak ve tahsilat" />
        <Empty>Bu bölümü görmek için para kayıtlarını görme izni gerekir.</Empty>
      </>
    );
  }
  const day = today();
  const year = yearParam((await searchParams).yil, day);
  const { rows, totals } = await getReceivableYear(year, day);
  return (
    <>
      <PageHeader
        title="Alacak ve tahsilat"
        description="Satırda müşteri ve hizmet, sütunda ay. Tutarlar KDV dahildir. Hücreye tıklayınca o ayın alacakları açılır."
      />
      <YearTabs current="/alacaklar/yillik" year={year} showPayroll={can(user, "payroll.view")} />
      <div className="mb-4">
        <YearNav path="/alacaklar/yillik" year={year} />
      </div>
      <Tiles
        items={[
          { label: "Beklenen", value: formatMoney(totals.expected) },
          { label: "Kasaya giren", value: formatMoney(totals.collected), tone: "good" },
          { label: "Kalan", value: formatMoney(totals.remaining) },
          { label: "Vadesi geçen", value: formatMoney(totals.overdue), tone: totals.overdue > 0 ? "bad" : undefined },
        ]}
      />
      {rows.length === 0 ? (
        <Empty>{year} yılı için alacak yok. Alacaklar, Alacaklar sayfasındaki “Alacakları üret” ile oluşur.</Empty>
      ) : (
        <>
          <YearGrid
            rows={rows}
            year={year}
            monthPath="/alacaklar"
            firstColumn="Müşteri"
            showKind={can(user, "finance.uninvoiced")}
            currentMonth={day.slice(0, 7)}
          />
          <Legend
            items={[
              { tone: "paid", label: "Ödendi" },
              { tone: "partial", label: "Kısmen ödendi" },
              { tone: "overdue", label: "Vadesi geçti" },
              { tone: "pending", label: "Bekliyor" },
            ]}
          />
        </>
      )}
    </>
  );
}
