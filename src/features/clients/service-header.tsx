import Link from "next/link";
import { Badge } from "@/components/ui/card";
import { formatDate, paymentTermLabel, periodLabel, SERVICE_STATUS } from "@/lib/format";
import type { ServiceHeaderData } from "./service-work";

export type ServiceTab = "ozet" | "kelimeler" | "backlink" | "denetim" | "icerik" | "ayarlar";

// Hizmetin bütün alt sayfalarında aynı görünen başlık ve sekmeler. SEO sekmeleri yalnızca katalogda
// "SEO hizmeti" işaretli hizmetlerde çıkar.
export function ServiceHeader({ service, active }: { service: ServiceHeaderData; active: ServiceTab }) {
  const base = `/musteriler/${service.clientId}/hizmetler/${service.id}`;
  const status = SERVICE_STATUS[service.status] ?? SERVICE_STATUS.active;
  const tabs: { key: ServiceTab; href: string; label: string }[] = [
    { key: "ozet", href: base, label: "Özet" },
    ...(service.isSeo
      ? [
          { key: "kelimeler" as const, href: `${base}/seo`, label: "Anahtar kelimeler" },
          { key: "backlink" as const, href: `${base}/backlink`, label: "Backlinkler" },
          { key: "denetim" as const, href: `${base}/denetim`, label: "Site denetimi" },
        ]
      : []),
    ...(service.isHosting ? [] : [{ key: "icerik" as const, href: `${base}/icerik`, label: "İçerik" }]),
    { key: "ayarlar", href: `${base}/ayarlar`, label: "Ücret ve ayarlar" },
  ];
  return (
    <header className="mb-6">
      <p className="mb-2 text-sm">
        <Link href={`/musteriler/${service.clientId}`} className="text-slate-600 underline-offset-4 hover:underline">
          ← {service.client}
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {service.client} · {service.title}
        </h1>
        <Badge className={status.className}>{status.label}</Badge>
        {service.isWhiteLabel ? <Badge className="bg-indigo-100 text-indigo-800">White-label</Badge> : null}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {service.type !== service.title ? `${service.type} · ` : ""}
        {periodLabel(service.billingPeriod, service.periodMonths)} · {paymentTermLabel(service.billsAt, service.paymentDueDays)} ·{" "}
        {formatDate(service.startDate)} – {service.endDate ? formatDate(service.endDate) : "süresiz"} · Sorumlu: {service.owner ?? "yok"}
      </p>
      <nav aria-label="Hizmet bölümleri" className="mt-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.key === active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
              tab.key === active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
