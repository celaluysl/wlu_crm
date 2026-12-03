import "server-only";
import { createClient } from "@/lib/supabase/server";

function check<T>(result: { data: T; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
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
    service: row.client_services ? row.client_services.name || row.client_services.services?.name || null : null,
    assignees: row.task_assignees.map((a) => ({ id: a.profile_id, name: personName(a.profiles) })),
    labels: row.task_labels.flatMap((l) => (l.labels ? [l.labels] : [])),
    checklistDone: row.task_checklist_items.filter((item) => item.is_done).length,
    checklistTotal: row.task_checklist_items.length,
  }));
}

export async function getTask(id: string) {
  const supabase = await createClient();
  const task = check(
    await supabase
      .from("tasks")
      .select(
        "id, title, description, status, priority, due_date, completed_at, created_at, client_id, client_service_id, recurring_template_id, archived_at, clients(name), client_services(name, services(name)), creator:profiles!tasks_created_by_fkey(full_name, email)",
      )
      .eq("id", id)
      .maybeSingle(),
  );
  if (!task) return null;
  const [assignees, checklist, labels, comments, times] = await Promise.all([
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
  return {
    ...task,
    creatorName: personName(task.creator),
    service: task.client_services ? task.client_services.name || task.client_services.services?.name || null : null,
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
    .map((row) => ({ value: row.id, label: `${row.clients?.name ?? "—"} · ${row.name || row.services?.name || "Hizmet"}` }))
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
      ? `${row.clients?.name ?? "—"} · ${row.client_services.name || row.client_services.services?.name || "Hizmet"}`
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
      service: row.client_services?.name || row.client_services?.services?.name || "Hizmet",
    }))
    .sort((a, b) => a.client.localeCompare(b.client, "tr"));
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
