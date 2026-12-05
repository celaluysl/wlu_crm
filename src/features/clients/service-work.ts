import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

// Hizmet sayfalarının (özet, SEO sekmeleri, ücret ve ayarlar) ortak başlığı için hizmetin kısa bilgisi.
// Aynı istekte birden çok kez istenirse veritabanına bir kez gidilir.
export const getServiceHeader = cache(async (serviceId: string) => {
  const supabase = await createClient();
  const [service, status] = await Promise.all([
    supabase
      .from("client_services")
      .select(
        "id, client_id, name, start_date, end_date, billing_period, period_months, bills_at, payment_due_days, is_white_label, report_required, owner:profiles!client_services_owner_id_fkey(full_name), services(name, is_seo, is_hosting), clients(name)",
      )
      .eq("id", serviceId)
      .maybeSingle(),
    supabase.from("client_service_statuses").select("status").eq("client_service_id", serviceId).maybeSingle(),
  ]);
  if (service.error) throw new Error(service.error.message);
  if (!service.data) return null;
  const row = service.data;
  return {
    id: row.id,
    clientId: row.client_id,
    client: row.clients?.name ?? "Müşteri",
    title: row.name || row.services?.name || "Hizmet",
    type: row.services?.name ?? "",
    isSeo: row.services?.is_seo ?? false,
    isHosting: row.services?.is_hosting ?? false,
    owner: row.owner?.full_name ?? null,
    startDate: row.start_date,
    endDate: row.end_date,
    billingPeriod: row.billing_period,
    periodMonths: row.period_months,
    billsAt: row.bills_at,
    paymentDueDays: row.payment_due_days,
    isWhiteLabel: row.is_white_label,
    reportRequired: row.report_required,
    status: status.data?.status ?? "active",
  };
});

export type ServiceHeaderData = NonNullable<Awaited<ReturnType<typeof getServiceHeader>>>;

const personName = (profile: { full_name: string | null; email: string } | null) => profile?.full_name || profile?.email || "";

// Hizmetin açık görevleri.
export async function listServiceTasks(serviceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, status, priority, due_date, task_assignees(profiles!task_assignees_profile_id_fkey(full_name, email))")
    .eq("client_service_id", serviceId)
    .is("archived_at", null)
    .not("status", "in", "(done,cancelled)")
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    assignees: row.task_assignees.map((a) => personName(a.profiles)).filter(Boolean),
  }));
}

// Hizmetin son raporları (yeniden eskiye).
export async function listServiceReports(serviceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reports")
    .select("id, period_month, status, sent_at, link")
    .eq("client_service_id", serviceId)
    .is("archived_at", null)
    .order("period_month", { ascending: false })
    .limit(6);
  if (error) throw new Error(error.message);
  return data;
}

export type ServiceWork = {
  openTasks: number;
  overdueTasks: number;
  reportStatus: string | null;
  keywords: number;
  top3: number;
  top10: number;
  averagePosition: number | null;
  lastCheck: string | null;
  auditScore: number | null;
  auditDate: string | null;
};

// Hizmetler listesi için: her hizmetin açık görevi, bu ayın raporu ve (SEO hizmetlerinde) sıra özeti ile son denetim puanı.
export async function listServicesWork(services: { id: string; clientId: string }[], day: string) {
  const result = new Map<string, ServiceWork>();
  if (services.length === 0) return result;
  const ids = services.map((s) => s.id);
  const clientIds = [...new Set(services.map((s) => s.clientId))];
  const supabase = await createClient();
  const [tasks, reports, keywords, audits] = await Promise.all([
    supabase
      .from("tasks")
      .select("client_service_id, due_date")
      .in("client_service_id", ids)
      .is("archived_at", null)
      .not("status", "in", "(done,cancelled)")
      .limit(5000),
    supabase
      .from("reports")
      .select("client_service_id, status")
      .in("client_service_id", ids)
      .eq("period_month", `${day.slice(0, 7)}-01`)
      .is("archived_at", null),
    supabase
      .from("seo_keywords")
      .select("client_service_id, seo_rankings(position, checked_on)")
      .in("client_service_id", ids)
      .is("archived_at", null)
      .order("checked_on", { referencedTable: "seo_rankings", ascending: false })
      .limit(1, { referencedTable: "seo_rankings" })
      .limit(5000),
    supabase
      .from("site_audits")
      .select("client_id, score, created_at")
      .in("client_id", clientIds)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  for (const query of [tasks, reports, keywords, audits]) {
    if (query.error) throw new Error(query.error.message);
  }
  const auditByClient = new Map<string, { score: number | null; date: string }>();
  for (const audit of audits.data ?? []) {
    if (!auditByClient.has(audit.client_id)) auditByClient.set(audit.client_id, { score: audit.score, date: audit.created_at });
  }
  for (const service of services) {
    const serviceTasks = (tasks.data ?? []).filter((t) => t.client_service_id === service.id);
    const latest = (keywords.data ?? []).filter((k) => k.client_service_id === service.id).map((k) => k.seo_rankings[0] ?? null);
    const ranked = latest.map((r) => r?.position ?? null).filter((p): p is number => p !== null);
    const audit = auditByClient.get(service.clientId);
    result.set(service.id, {
      openTasks: serviceTasks.length,
      overdueTasks: serviceTasks.filter((t) => t.due_date && t.due_date < day).length,
      reportStatus: (reports.data ?? []).find((r) => r.client_service_id === service.id)?.status ?? null,
      keywords: latest.length,
      top3: ranked.filter((p) => p <= 3).length,
      top10: ranked.filter((p) => p <= 10).length,
      averagePosition: ranked.length > 0 ? ranked.reduce((sum, p) => sum + p, 0) / ranked.length : null,
      lastCheck:
        latest
          .map((r) => r?.checked_on)
          .filter((v): v is string => Boolean(v))
          .sort()
          .at(-1) ?? null,
      auditScore: audit?.score ?? null,
      auditDate: audit?.date ?? null,
    });
  }
  return result;
}
