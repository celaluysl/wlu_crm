import "server-only";
import { createClient } from "@/lib/supabase/server";

// Kişinin kendi bildirimleri; veritabanı kuralı başkasınınkini zaten göstermez.
export async function listNotifications() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function countUnreadNotifications() {
  const supabase = await createClient();
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

// Kişinin tamamlanmamış hatırlatmaları: kendisine kurulanlar ve başkasına kurdukları.
export async function listReminders() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reminders")
    .select(
      "id, profile_id, created_by, remind_on, note, client_id, task_id, clients(name), tasks(title), target:profiles!reminders_profile_id_fkey(full_name, email), author:profiles!reminders_created_by_fkey(full_name, email)",
    )
    .is("done_at", null)
    .is("archived_at", null)
    .order("remind_on")
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    profileId: row.profile_id,
    createdBy: row.created_by,
    remindOn: row.remind_on,
    note: row.note,
    clientId: row.client_id,
    client: row.clients?.name ?? null,
    taskId: row.task_id,
    task: row.tasks?.title ?? null,
    target: row.target?.full_name || row.target?.email || "",
    author: row.author?.full_name || row.author?.email || "",
  }));
}

// Menüdeki sayı: günü gelmiş, kişinin kendisine ait hatırlatmalar.
export async function countDueReminders(profileId: string, today: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("reminders")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .lte("remind_on", today)
    .is("done_at", null)
    .is("archived_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

// Kişinin çalışan sayacı (en çok bir tane olabilir).
export async function getRunningTimer() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_timers")
    .select("id, task_id, started_at, tasks(title)")
    .is("stopped_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { id: data.id, taskId: data.task_id, startedAt: data.started_at, title: data.tasks?.title ?? "Görev" } : null;
}
