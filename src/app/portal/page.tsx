import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { monthLabel } from "@/features/finance/labels";
import { portalSignOut } from "@/features/portal/session";
import { formatDate, formatMoney } from "@/lib/format";
import { PORTAL_COOKIE } from "@/lib/portal-auth";
import { createAdminClient } from "@/lib/supabase/admin";

// Müşteri portalı: müşteri, ekibin açtığı hesapla (kullanıcı adı ve şifre) girer. Arama motorlarına kapalıdır.
export const metadata: Metadata = {
  title: "Müşteri portalı",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Service = { name: string; service: string; start_date: string; end_date: string | null };
type Report = { period_month: string; sent_at: string | null; link: string | null; name: string; service: string };
type Receivable = {
  description: string | null;
  period_month: string;
  due_date: string;
  gross_amount: number;
  remaining_amount: number;
  status: string;
  invoice_number: string | null;
};
type PortalData = {
  client: string;
  user: string;
  show_finance: boolean;
  services: Service[];
  reports: Report[];
  receivables: Receivable[];
};

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: "Ödendi", className: "bg-emerald-100 text-emerald-800" },
  partial: { label: "Kısmen ödendi", className: "bg-sky-100 text-sky-800" },
  overdue: { label: "Vadesi geçti", className: "bg-rose-100 text-rose-800" },
  pending: { label: "Bekliyor", className: "bg-slate-200 text-slate-700" },
};

export default function PortalPage() {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <Suspense fallback={<p className="text-sm text-slate-500">Yükleniyor…</p>}>
          <Portal />
        </Suspense>
      </div>
    </main>
  );
}

async function Portal() {
  const token = (await cookies()).get(PORTAL_COOKIE)?.value ?? "";
  const admin = createAdminClient();
  const valid = /^[A-Za-z0-9_-]{40,64}$/.test(token);
  const { data } = valid && admin ? await admin.rpc("portal_view", { p_token: token }) : { data: null };
  const portal = data as PortalData | null;
  // Oturum yoksa, süresi dolduysa ya da hesap kapatıldıysa giriş sayfasına gidilir.
  if (!portal) redirect("/portal/giris");
  const card = "rounded-xl border border-slate-200 bg-white p-5";
  const due = portal.receivables.filter((r) => r.remaining_amount > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold tracking-tight text-slate-500">Welistup</p>
        <form action={portalSignOut} className="flex items-center gap-3 text-sm text-slate-600">
          <span>{portal.user}</span>
          <button type="submit" className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-white">
            Çıkış
          </button>
        </form>
      </div>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{portal.client}</h1>
        <p className="mt-1 text-sm text-slate-600">Hizmetleriniz ve raporlarınız.</p>
      </header>

      <section className={card}>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Süren hizmetler</h2>
        {portal.services.length === 0 ? (
          <p className="text-sm text-slate-500">Süren hizmet yok.</p>
        ) : (
          <ul className="divide-y divide-slate-200 text-sm">
            {portal.services.map((service, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium text-slate-900">{service.name}</span>
                  {service.name !== service.service ? <span className="text-slate-500"> · {service.service}</span> : null}
                </span>
                <span className="text-xs text-slate-500">
                  {formatDate(service.start_date)} tarihinden beri{service.end_date ? ` · ${formatDate(service.end_date)} tarihine kadar` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Raporlar</h2>
        {portal.reports.length === 0 ? (
          <p className="text-sm text-slate-500">Henüz gönderilmiş rapor yok.</p>
        ) : (
          <ul className="divide-y divide-slate-200 text-sm">
            {portal.reports.map((report, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium text-slate-900">{monthLabel(report.period_month.slice(0, 7))}</span>
                  <span className="text-slate-600"> · {report.name}</span>
                </span>
                <span className="flex items-center gap-3 text-xs text-slate-500">
                  {report.sent_at ? `${formatDate(report.sent_at)} gönderildi` : null}
                  {report.link && /^https?:\/\//i.test(report.link) ? (
                    <a href={report.link} target="_blank" rel="noreferrer noopener" className="font-medium text-slate-900 underline underline-offset-4">
                      Raporu aç
                    </a>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {portal.show_finance ? (
        <section className={card}>
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Faturalar ve ödemeler</h2>
          <p className="mb-3 text-xs text-slate-500">
            {due.length === 0
              ? "Bekleyen ödemeniz yok."
              : `Bekleyen toplam: ${formatMoney(due.reduce((sum, r) => sum + Number(r.remaining_amount), 0))}`}
          </p>
          {portal.receivables.length === 0 ? (
            <p className="text-sm text-slate-500">Kayıt yok.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Dönem</th>
                    <th className="py-2 pr-3 font-medium">Fatura</th>
                    <th className="py-2 pr-3 font-medium">Vade</th>
                    <th className="py-2 pr-3 text-right font-medium">Tutar</th>
                    <th className="py-2 pr-3 text-right font-medium">Kalan</th>
                    <th className="py-2 font-medium">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {portal.receivables.map((r, index) => {
                    const status = STATUS[r.status] ?? STATUS.pending;
                    return (
                      <tr key={index}>
                        <td className="py-2 pr-3">{r.description ?? monthLabel(r.period_month.slice(0, 7))}</td>
                        <td className="py-2 pr-3 tabular-nums">{r.invoice_number ?? "—"}</td>
                        <td className="py-2 pr-3">{formatDate(r.due_date)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(Number(r.gross_amount))}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(Number(r.remaining_amount))}</td>
                        <td className="py-2">
                          <span className={`inline-flex rounded px-1.5 py-0.5 text-xs font-medium ${status.className}`}>{status.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
