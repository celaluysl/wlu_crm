import "server-only";
import { createClient } from "@/lib/supabase/server";

function check<T>(result: { data: T; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// Hizmetin görünen adı. Aynı adı (alan adını) taşıyan iki hizmet karışmasın diye türü de yazılır.
function serviceLabel(cs: { name: string | null; services: { name: string } | null } | null) {
  if (!cs) return null;
  const type = cs.services?.name ?? "";
  if (!cs.name) return type || "Hizmet";
  return type && type !== cs.name ? `${cs.name} (${type})` : cs.name;
}

const personName = (profile: { full_name: string | null; email: string } | null) => profile?.full_name || profile?.email || "";

// Arşivlenmemiş görevler. Biten görevlerden yalnızca son 14 gününkiler gelir.
export async function listTasks() {
  const supabase = await createClient();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const rows = check(
    await supabase
      .from("tasks")
      .select(
        "id, title, status, priority, due_date, completed_at, created_by, clients(name), client_services(name, services(name)), task_assignees(profile_id, profiles!task_assignees_profile_id_fkey(full_name, email)), task_labels(labels(name, color)), task_checklist_items(is_done)",
      )
      .is("archived_at", null)
      .neq("status", "cancelled")
      .or(`status.neq.done,completed_at.gte.${since}`)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(500),
  ) ?? [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    createdBy: row.created_by,
    client: row.clients?.name ?? null,
    service: serviceLabel(row.client_services),
    assignees: row.task_assignees.map((a) => ({ id: a.profile_id, name: personName(a.profiles) })),
    labels: row.task_labels.flatMap((l) => (l.labels ? [l.labels] : [])),
    checklistDone: row.task_checklist_items.filter((item) => item.is_done).length,
    checklistTotal: row.task_checklist_items.length,
  }));
}

export async function getTask(id: string) {
  const supabase = await createClient();
  // Görev ve parçaları birlikte istenir; görev yoksa ötekiler boş döner.
  const [taskResult, assignees, checklist, labels, comments, times] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "id, title, description, status, priority, due_date, completed_at, created_at, client_id, client_service_id, recurring_template_id, archived_at, clients(name), client_services(name, services(name)), creator:profiles!tasks_created_by_fkey(full_name, email)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("task_assignees").select("id, profile_id, profiles!task_assignees_profile_id_fkey(full_name, email)").eq("task_id", id),
    supabase.from("task_checklist_items").select("id, title, is_done, position").eq("task_id", id).order("position").order("created_at"),
    supabase.from("task_labels").select("id, label_id, labels(name, color)").eq("task_id", id),
    supabase
      .from("task_comments")
      .select("id, body, created_at, author:profiles!task_comments_created_by_fkey(full_name, email)")
      .eq("task_id", id)
      .order("created_at"),
    supabase
      .from("time_entries")
      .select("id, profile_id, entry_date, minutes, notes, profiles!time_entries_profile_id_fkey(full_name, email)")
      .eq("task_id", id)
      .is("archived_at", null)
      .order("entry_date", { ascending: false }),
  ]);
  const task = check(taskResult);
  if (!task) return null;
  return {
    ...task,
    creatorName: personName(task.creator),
    service: serviceLabel(task.client_services),
    assignees: (check(assignees) ?? []).map((a) => ({ id: a.id, profileId: a.profile_id, name: personName(a.profiles) })),
    checklist: check(checklist) ?? [],
    labels: check(labels) ?? [],
    comments: (check(comments) ?? []).map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, author: personName(c.author) })),
    times: (check(times) ?? []).map((t) => ({
      id: t.id,
      profileId: t.profile_id,
      date: t.entry_date,
      minutes: t.minutes,
      notes: t.notes,
      name: personName(t.profiles),
    })),
  };
}

// Görev ve rapor açarken seçilecek hizmetler: "Müşteri · Hizmet".
export async function listServiceOptions() {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("client_services")
      .select("id, name, end_date, services(name), clients(name)")
      .is("archived_at", null),
  ) ?? [];
  return rows
    .map((row) => ({ value: row.id, label: `${row.clients?.name ?? "—"} · ${serviceLabel(row)}` }))
    .sort((a, b) => a.label.localeCompare(b.label, "tr"));
}

export async function listLabels() {
  const supabase = await createClient();
  return check(await supabase.from("labels").select("id, name, color").is("archived_at", null).order("name")) ?? [];
}

export async function listTaskTemplates() {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("recurring_task_templates")
      .select(
        "id, title, priority, day_of_month, clients(name), client_services(name, services(name)), recurring_task_template_assignees(profiles!recurring_task_template_assignees_profile_id_fkey(full_name, email))",
      )
      .is("archived_at", null)
      .order("day_of_month"),
  ) ?? [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    priority: row.priority,
    day: row.day_of_month,
    target: row.client_services
      ? `${row.clients?.name ?? "—"} · ${serviceLabel(row.client_services)}`
      : "Genel",
    assignees: row.recurring_task_template_assignees.map((a) => personName(a.profiles)).filter(Boolean),
  }));
}

export async function listReports(month: string) {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("reports")
      .select("id, client_service_id, status, sent_at, link, notes, client_services(name, services(name), clients(name))")
      .eq("period_month", `${month}-01`)
      .is("archived_at", null),
  ) ?? [];
  return rows
    .map((row) => ({
      id: row.id,
      serviceId: row.client_service_id,
      status: row.status,
      sentAt: row.sent_at,
      link: row.link,
      notes: row.notes,
      client: row.client_services?.clients?.name ?? "—",
      service: serviceLabel(row.client_services) ?? "Hizmet",
    }))
    .sort((a, b) => a.client.localeCompare(b.client, "tr"));
}

// Rapor takvimi: rapor gerektiren ve o ay süren hizmetler, rapor günü ve o ayın rapor kaydıyla birlikte.
export async function listReportSchedule(month: string) {
  const supabase = await createClient();
  const [year, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  const [services, reports] = await Promise.all([
    supabase
      .from("client_services")
      .select("id, client_id, name, report_day, start_date, end_date, services(name), clients(name, archived_at), owner:profiles!client_services_owner_id_fkey(full_name)")
      .eq("report_required", true)
      .is("archived_at", null)
      .lte("start_date", end)
      .or(`end_date.is.null,end_date.gte.${month}-01`),
    supabase.from("reports").select("id, client_service_id, status, sent_at").eq("period_month", `${month}-01`).is("archived_at", null),
  ]);
  const reportRows = check(reports) ?? [];
  return (check(services) ?? [])
    .filter((service) => !service.clients?.archived_at)
    .map((service) => {
      const report = reportRows.find((r) => r.client_service_id === service.id) ?? null;
      const day = service.report_day ?? 1;
      return {
        serviceId: service.id,
        clientId: service.client_id,
        client: service.clients?.name ?? "—",
        service: serviceLabel(service) ?? "Hizmet",
        owner: service.owner?.full_name ?? null,
        dueDate: `${month}-${String(day).padStart(2, "0")}`,
        hasDay: service.report_day !== null,
        reportId: report?.id ?? null,
        status: report?.status ?? null,
        sentAt: report?.sent_at ?? null,
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.client.localeCompare(b.client, "tr"));
}

// Bir hizmette bir ay içinde kimin ne kadar çalıştığı. tasks.view izni olmayan yalnızca kendi süresini görür.
export async function listServiceTime(serviceId: string, month: string) {
  const supabase = await createClient();
  const [year, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  const rows = check(
    await supabase
      .from("time_entries")
      .select("minutes, profile_id, profiles!time_entries_profile_id_fkey(full_name, email)")
      .eq("client_service_id", serviceId)
      .gte("entry_date", `${month}-01`)
      .lte("entry_date", end)
      .is("archived_at", null)
      .limit(5000),
  ) ?? [];
  const byPerson = new Map<string, { name: string; minutes: number }>();
  for (const row of rows) {
    const current = byPerson.get(row.profile_id) ?? { name: personName(row.profiles), minutes: 0 };
    current.minutes += row.minutes;
    byPerson.set(row.profile_id, current);
  }
  return [...byPerson.values()].sort((a, b) => b.minutes - a.minutes);
}

// Bir müşterinin açık görevleri (müşteri sayfası için).
export async function listClientTasks(clientId: string) {
  const supabase = await createClient();
  const rows = check(
    await supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, task_assignees(profiles!task_assignees_profile_id_fkey(full_name, email))")
      .eq("client_id", clientId)
      .is("archived_at", null)
      .not("status", "in", "(done,cancelled)")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(50),
  ) ?? [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    dueDate: row.due_date,
    assignees: row.task_assignees.map((a) => personName(a.profiles)).filter(Boolean),
  }));
}

// Bir ayın süre kayıtları. Kişi kendi kayıtlarını, tasks.view izni olan hepsini görür (veritabanı kuralı).
export async function listTimeEntries(month: string) {
  const supabase = await createClient();
  const [year, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  const rows = check(
    await supabase
      .from("time_entries")
      .select(
        "id, entry_date, minutes, notes, task_id, profiles!time_entries_profile_id_fkey(full_name, email), tasks(title), client_services(name, services(name), clients(name))",
      )
      .gte("entry_date", `${month}-01`)
      .lte("entry_date", end)
      .is("archived_at", null)
      .order("entry_date", { ascending: false })
      .limit(5000),
  ) ?? [];
  return rows.map((row) => ({
    id: row.id,
    date: row.entry_date,
    minutes: row.minutes,
    notes: row.notes,
    taskId: row.task_id,
    task: row.tasks?.title ?? null,
    person: personName(row.profiles),
    client: row.client_services?.clients?.name ?? "Müşterisiz",
    service: serviceLabel(row.client_services),
  }));
}
