import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SummaryStrip } from "@/components/ui/summary";
import { Badge, Card, Empty } from "@/components/ui/card";
import { listAllServices } from "@/features/clients/queries";
import { listServicesWork } from "@/features/clients/service-work";
import { REPORT_STATUS } from "@/features/tasks/labels";
import { can, requireUser } from "@/lib/auth/current-user";
import { ACCOUNT_KIND_LABELS, formatDate, formatMoney, periodLabel, SERVICE_STATUS, today } from "@/lib/format";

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
  const day = today();
  const work = await listServicesWork(shown, day);
  // Seçilen türün bütün hizmetleri SEO ise liste sıra ve denetim sütunlarıyla gösterilir.
  const seoView = type !== null && shown.length > 0 && shown.every((s) => s.isSeo);
  const of = (id: string) => work.get(id);
  const sum = (pick: (w: NonNullable<ReturnType<typeof of>>) => number) => shown.reduce((total, s) => total + (of(s.id) ? pick(of(s.id)!) : 0), 0);
  const staleLimit = new Date(new Date(`${day}T00:00:00Z`).getTime() - 35 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const stale = shown.filter((s) => s.status === "active" && (of(s.id)?.lastCheck ?? "") < staleLimit).length;
  const reportCell = (service: (typeof shown)[number]) => {
    if (!service.reportRequired) return <span className="text-slate-400">—</span>;
    const status = of(service.id)?.reportStatus ?? null;
    const label = status ? (REPORT_STATUS[status] ?? REPORT_STATUS.pending) : { label: "Açılmadı", className: "bg-amber-100 text-amber-800" };
    return <Badge className={label.className}>{label.label}</Badge>;
  };
  const taskCell = (service: (typeof shown)[number]) => {
    const w = of(service.id);
    if (!w || w.openTasks === 0) return <span className="text-slate-400">—</span>;
    return (
      <>
        {w.openTasks}
        {w.overdueTasks > 0 ? <span className="ml-1 text-xs font-medium text-rose-700">{w.overdueTasks} gecikmiş</span> : null}
      </>
    );
  };
  const priceCell = (service: (typeof shown)[number]) =>
    service.price ? (
      <>
        {formatMoney(service.price.amount ?? 0, service.price.currency ?? "TRY")}
        {canUninvoiced && service.price.account_kind === "uninvoiced" ? (
          <span className="ml-1.5 text-xs text-slate-500">{ACCOUNT_KIND_LABELS.uninvoiced}</span>
        ) : null}
      </>
    ) : (
      "—"
    );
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
        description={
          seoView
            ? "SEO müşterileri: kelime sıraları, son denetim, açık görevler ve bu ayın raporu. Satıra tıklayınca müşterinin SEO çalışma sayfası açılır."
            : "Bütün müşterilerin hizmetleri, türe göre. Satıra tıklayınca hizmetin çalışma sayfası açılır. Hosting kayıtları ayrı sayfadadır; yeni hizmet müşteri sayfasından eklenir."
        }
      />
      <SummaryStrip
        items={
          seoView
            ? [
                { label: "Süren SEO hizmeti", value: String(shown.filter((s) => s.status === "active").length) },
                { label: "Takip edilen kelime · ilk 10’da", value: `${sum((w) => w.keywords)} · ${sum((w) => w.top10)}` },
                { label: "35 gündür sıra girilmeyen", value: String(stale), tone: stale > 0 ? "warn" : undefined },
                { label: "Gecikmiş görev", value: String(sum((w) => w.overdueTasks)), tone: sum((w) => w.overdueTasks) > 0 ? "bad" : undefined },
              ]
            : [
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
                { label: "Gecikmiş görev", value: String(sum((w) => w.overdueTasks)), tone: sum((w) => w.overdueTasks) > 0 ? "bad" : undefined },
              ]
        }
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
          {seoView ? (
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2 pr-3 font-medium">Müşteri</th>
                  <th className="py-2 pr-3 font-medium">Sorumlu</th>
                  <th className="py-2 pr-3 text-right font-medium">Kelime</th>
                  <th className="py-2 pr-3 text-right font-medium">İlk 3</th>
                  <th className="py-2 pr-3 text-right font-medium">İlk 10</th>
                  <th className="py-2 pr-3 text-right font-medium">Ort. sıra</th>
                  <th className="py-2 pr-3 font-medium">Son ölçüm</th>
                  <th className="py-2 pr-3 text-right font-medium">Denetim</th>
                  <th className="py-2 pr-3 font-medium">Açık görev</th>
                  <th className="py-2 pr-3 font-medium">Bu ay rapor</th>
                  <th className="py-2 text-right font-medium">Fiyat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {shown.map((service) => {
                  const w = of(service.id);
                  const status = SERVICE_STATUS[service.status] ?? SERVICE_STATUS.active;
                  const base = `/musteriler/${service.clientId}/hizmetler/${service.id}`;
                  return (
                    <tr key={service.id}>
                      <td className="py-2 pr-3">
                        <Link href={base} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                          {service.client}
                        </Link>
                        {service.status !== "active" ? <Badge className={`ml-2 ${status.className}`}>{status.label}</Badge> : null}
                        {service.isWhiteLabel ? <Badge className="ml-2 bg-indigo-100 text-indigo-800">White-label</Badge> : null}
                        {service.name !== service.type ? <span className="block text-xs text-slate-500">{service.name}</span> : null}
                      </td>
                      <td className="py-2 pr-3 text-slate-700">{service.owner ?? "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {w && w.keywords > 0 ? (
                          <Link href={`${base}/seo`} className="underline-offset-4 hover:underline">
                            {w.keywords}
                          </Link>
                        ) : (
                          <Link href={`${base}/seo`} className="text-xs text-amber-700 underline underline-offset-4">
                            kelime ekle
                          </Link>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{w && w.keywords > 0 ? w.top3 : "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{w && w.keywords > 0 ? w.top10 : "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {w?.averagePosition != null ? w.averagePosition.toFixed(1).replace(".", ",") : "—"}
                      </td>
                      <td className={`py-2 pr-3 ${w?.lastCheck && w.lastCheck < staleLimit ? "text-amber-700" : "text-slate-700"}`}>
                        {w?.lastCheck ? formatDate(w.lastCheck) : "—"}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <Link href={`${base}/denetim`} className="underline-offset-4 hover:underline">
                          {w?.auditScore != null ? w.auditScore : "—"}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{taskCell(service)}</td>
                      <td className="py-2 pr-3">{reportCell(service)}</td>
                      <td className="py-2 text-right tabular-nums">{priceCell(service)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-2 pr-3 font-medium">Hizmet</th>
                  <th className="py-2 pr-3 font-medium">Müşteri</th>
                  <th className="py-2 pr-3 font-medium">Durum</th>
                  <th className="py-2 pr-3 font-medium">Sorumlu</th>
                  <th className="py-2 pr-3 font-medium">Açık görev</th>
                  <th className="py-2 pr-3 font-medium">Bu ay rapor</th>
                  <th className="py-2 pr-3 font-medium">Dönem</th>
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
                      <td className="py-2 pr-3 text-slate-700">{service.owner ?? "—"}</td>
                      <td className="py-2 pr-3 tabular-nums">{taskCell(service)}</td>
                      <td className="py-2 pr-3">{reportCell(service)}</td>
                      <td className="py-2 pr-3 text-slate-700">{periodLabel(service.billingPeriod, service.periodMonths)}</td>
                      <td className="py-2 text-right tabular-nums">{priceCell(service)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </>
  );
}
