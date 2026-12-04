import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SummaryStrip } from "@/components/ui/summary";
import { Badge, Card, Empty } from "@/components/ui/card";
import { listAllServices } from "@/features/clients/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { ACCOUNT_KIND_LABELS, formatDate, formatMoney, periodLabel, SERVICE_STATUS } from "@/lib/format";

export const metadata: Metadata = { title: "Hizmetler" };

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ tur?: string; durum?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const canUninvoiced = can(user, "finance.uninvoiced");
  const all = (await listAllServices()).filter((s) => !s.isHosting);
  const showEnded = params.durum === "hepsi";
  const live = showEnded ? all : all.filter((s) => s.status !== "ended");
  const types = [...new Set(live.map((s) => s.type))].sort((a, b) => a.localeCompare(b, "tr"));
  const type = params.tur && types.includes(params.tur) ? params.tur : null;
  const shown = type ? live.filter((s) => s.type === type) : live;
  const monthly = shown
    .filter((s) => s.billingPeriod === "monthly" && s.status === "active" && s.price)
    .reduce((sum, s) => sum + (s.price?.amount ?? 0), 0);
  const running = live.filter((s) => s.status === "active");
  const href = (t: string | null) => {
    const query = new URLSearchParams();
    if (t) query.set("tur", t);
    if (showEnded) query.set("durum", "hepsi");
    const text = query.toString();
    return text ? `/hizmetler?${text}` : "/hizmetler";
  };
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${active ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700 hover:bg-slate-50"}`;

  return (
    <>
      <PageHeader
        title="Hizmetler"
        description="Bütün müşterilerin hizmetleri, türe göre. Hosting kayıtları ayrı sayfadadır. Yeni hizmet müşteri sayfasından eklenir."
      />
      <SummaryStrip
        items={[
          { label: "Süren hizmet", value: String(running.length) },
          {
            label: "Sorumlusu olmayan",
            value: String(running.filter((s) => !s.owner).length),
            tone: running.some((s) => !s.owner) ? "warn" : undefined,
          },
          ...(can(user, "prices.view")
            ? [
                {
                  label: "Fiyatı olmayan",
                  value: String(running.filter((s) => !s.price).length),
                  tone: running.some((s) => !s.price) ? ("bad" as const) : undefined,
                },
              ]
            : []),
          { label: "Durdurulmuş", value: String(live.filter((s) => s.status === "paused").length) },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={href(null)} className={tab(type === null)}>
          Hepsi ({live.length})
        </Link>
        {types.map((t) => (
          <Link key={t} href={href(t)} className={tab(type === t)}>
            {t} ({live.filter((s) => s.type === t).length})
          </Link>
        ))}
        <Link
          href={showEnded ? (type ? `/hizmetler?tur=${encodeURIComponent(type)}` : "/hizmetler") : `/hizmetler?durum=hepsi${type ? `&tur=${encodeURIComponent(type)}` : ""}`}
          className="ml-auto text-sm text-slate-500 underline underline-offset-4 hover:text-slate-900"
        >
          {showEnded ? "Bitenleri gizle" : "Bitenleri de göster"}
        </Link>
      </div>

      <Card title={`${type ?? "Bütün hizmetler"} (${shown.length})${monthly > 0 ? ` · aylık ${formatMoney(monthly)} (KDV hariç)` : ""}`}>
        {shown.length === 0 ? <Empty>Hizmet yok.</Empty> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2 pr-3 font-medium">Hizmet</th>
                <th className="py-2 pr-3 font-medium">Müşteri</th>
                <th className="py-2 pr-3 font-medium">Durum</th>
                <th className="py-2 pr-3 font-medium">Dönem</th>
                <th className="py-2 pr-3 font-medium">Başlangıç</th>
                <th className="py-2 pr-3 font-medium">Sorumlu</th>
                <th className="py-2 text-right font-medium">Fiyat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {shown.map((service) => {
                const status = SERVICE_STATUS[service.status] ?? SERVICE_STATUS.active;
                return (
                  <tr key={service.id}>
                    <td className="py-2 pr-3">
                      <Link
                        href={`/musteriler/${service.clientId}/hizmetler/${service.id}`}
                        className="font-medium text-slate-900 underline-offset-4 hover:underline"
                      >
                        {service.name}
                      </Link>
                      {service.isWhiteLabel ? <Badge className="ml-2 bg-indigo-100 text-indigo-800">White-label</Badge> : null}
                      {service.type !== service.name ? <span className="block text-xs text-slate-500">{service.type}</span> : null}
                    </td>
                    <td className="py-2 pr-3">
                      <Link href={`/musteriler/${service.clientId}`} className="text-slate-700 underline-offset-4 hover:underline">
                        {service.client}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge className={status.className}>{status.label}</Badge>
                    </td>
                    <td className="py-2 pr-3 text-slate-700">{periodLabel(service.billingPeriod, service.periodMonths)}</td>
                    <td className="py-2 pr-3 text-slate-700">{formatDate(service.startDate)}</td>
                    <td className="py-2 pr-3 text-slate-700">{service.owner ?? "—"}</td>
                    <td className="py-2 text-right tabular-nums">
                      {service.price ? (
                        <>
                          {formatMoney(service.price.amount ?? 0, service.price.currency ?? "TRY")}
                          {canUninvoiced && service.price.account_kind === "uninvoiced" ? (
                            <span className="ml-1.5 text-xs text-slate-500">{ACCOUNT_KIND_LABELS.uninvoiced}</span>
                          ) : null}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
