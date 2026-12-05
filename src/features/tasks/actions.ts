"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { dateOrNull, describeDbError, intOrNull, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import { mailProfiles } from "@/lib/mail";
import { createClient } from "@/lib/supabase/server";
import { LABEL_COLORS, REPORT_STATUS, TASK_PRIORITY, TASK_STATUS } from "./labels";

const now = () => new Date().toISOString();

function refresh(taskId?: string | null) {
  revalidatePath("/gorevler");
  revalidatePath("/raporlar");
  revalidatePath("/musteriler", "layout");
  if (taskId) revalidatePath(`/gorevler/${taskId}`);
}

const priorityOf = (formData: FormData) => {
  const value = text(formData, "priority");
  return value in TASK_PRIORITY ? value : "normal";
};

// --- Görev -------------------------------------------------------------------

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const title = text(formData, "title");
  if (!title) return { error: "Görev başlığı gerekli." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      title,
      description: textOrNull(formData, "description"),
      client_service_id: uuidOrNull(formData, "client_service_id"),
      due_date: dateOrNull(formData, "due_date"),
      priority: priorityOf(formData),
    })
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Görev açılamadı.") };
  const assignee = uuidOrNull(formData, "assignee_id");
  if (assignee) {
    const { error: assignError } = await supabase.from("task_assignees").insert({ task_id: data.id, profile_id: assignee });
    if (assignError) {
      refresh();
      return { error: `Görev açıldı ama görevli yazılamadı: ${describeDbError(assignError, "bilinmeyen hata")}` };
    }
  }
  if (assignee && assignee !== user.id) {
    await mailProfiles([assignee], `Size bir görev verildi: ${title}`, [`${user.fullName || "Bir ekip arkadaşınız"} size bir görev verdi.`, title], `/gorevler/${data.id}`);
  }
  refresh();
  return { success: "Görev açıldı." };
}

export async function updateTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const title = text(formData, "title");
  if (!id) return { error: "Geçersiz istek." };
  if (!title) return { error: "Görev başlığı gerekli." };
  const status = text(formData, "status");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({
      title,
      description: textOrNull(formData, "description"),
      client_service_id: uuidOrNull(formData, "client_service_id"),
      due_date: dateOrNull(formData, "due_date"),
      priority: priorityOf(formData),
      ...(status in TASK_STATUS ? { status } : {}),
    })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Görev güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(id);
  return { success: "Kaydedildi." };
}

export async function setTaskStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const status = text(formData, "status");
  if (!id || !(status in TASK_STATUS)) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update({ status }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Durum değiştirilemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(id);
}

export async function archiveTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update({ archived_at: now() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Görev arşivlenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(id);
  redirect("/gorevler");
}

// --- Görevin parçaları -------------------------------------------------------

export async function addAssignee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const profileId = uuidOrNull(formData, "profile_id");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!profileId) return { error: "Kişi seçin." };
  const supabase = await createClient();
  const { error } = await supabase.from("task_assignees").insert({ task_id: taskId, profile_id: profileId });
  if (error) return { error: error.code === "23505" ? "Bu kişi zaten görevli." : describeDbError(error, "Görevli eklenemedi.") };
  if (profileId !== user.id) {
    const { data: task } = await supabase.from("tasks").select("title").eq("id", taskId).maybeSingle();
    await mailProfiles(
      [profileId],
      `Size bir görev verildi: ${task?.title ?? ""}`,
      [`${user.fullName || "Bir ekip arkadaşınız"} size bir görev verdi.`, task?.title ?? ""],
      `/gorevler/${taskId}`,
    );
  }
  refresh(taskId);
}

// Görevli, kontrol listesi satırı ya da etiket bağını kaldırır.
export async function removeTaskPart(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const taskId = uuidOrNull(formData, "task_id");
  const table = text(formData, "table");
  if (!id || !["task_assignees", "task_checklist_items", "task_labels"].includes(table)) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(table as "task_assignees")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(taskId);
}

// "@Ad", "@Soyad" ya da "@AdSoyad" yazılan kişileri bulur. Aynı adı taşıyan birden çok kişi varsa hepsi sayılır.
const fold = (value: string) => value.toLocaleLowerCase("tr").replace(/\s+/g, "");
function mentionedIds(body: string, people: { id: string; full_name: string }[]) {
  const tokens = new Set([...body.matchAll(/@([\p{L}\d._-]+)/gu)].map((match) => fold(match[1])));
  if (tokens.size === 0) return [];
  return people
    .filter((person) => {
      const parts = person.full_name.trim().split(/\s+/).filter(Boolean);
      if (parts.length === 0) return false;
      return [fold(person.full_name), fold(parts[0]), fold(parts[parts.length - 1])].some((name) => tokens.has(name));
    })
    .map((person) => person.id);
}

export async function addComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const body = text(formData, "body");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!body) return { error: "Yorum boş olamaz." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_comments").insert({ task_id: taskId, body }).select("id").single();
  if (error) return { error: describeDbError(error, "Yorum eklenemedi.") };
  refresh(taskId);
  if (!body.includes("@")) return;
  const { data: people } = await supabase.from("profiles").select("id, full_name").eq("is_active", true).is("archived_at", null);
  const ids = mentionedIds(body, people ?? []).filter((id) => id !== user.id).slice(0, 20);
  if (ids.length === 0) return;
  const { error: notifyError } = await supabase.rpc("notify_mentions", { p_comment_id: data.id, p_profile_ids: ids });
  if (notifyError) return { error: `Yorum eklendi ama bildirim gönderilemedi: ${describeDbError(notifyError, "bilinmeyen hata")}` };
  await mailProfiles(ids, `${user.fullName || "Bir ekip arkadaşınız"} bir yorumda sizden bahsetti`, [body], `/gorevler/${taskId}`);
  revalidatePath("/", "layout");
}

export async function addChecklistItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const title = text(formData, "title");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!title) return { error: "Madde boş olamaz." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("task_checklist_items")
    .insert({ task_id: taskId, title, position: intOrNull(formData, "position") ?? 0 });
  if (error) return { error: describeDbError(error, "Madde eklenemedi.") };
  refresh(taskId);
}

export async function toggleChecklistItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const taskId = uuidOrNull(formData, "task_id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_checklist_items")
    .update({ is_done: formData.get("is_done") === "true" })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Madde işaretlenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(taskId);
}

export async function addTaskLabel(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const labelId = uuidOrNull(formData, "label_id");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!labelId) return { error: "Etiket seçin." };
  const supabase = await createClient();
  const { error } = await supabase.from("task_labels").insert({ task_id: taskId, label_id: labelId });
  if (error) return { error: error.code === "23505" ? "Bu etiket zaten takılı." : describeDbError(error, "Etiket takılamadı.") };
  refresh(taskId);
}

// --- Süre --------------------------------------------------------------------

export async function addTimeEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const date = dateOrNull(formData, "entry_date");
  const hours = Number.parseFloat(text(formData, "hours").replace(",", ".") || "0");
  const extra = intOrNull(formData, "minutes") ?? 0;
  const minutes = Math.round((Number.isFinite(hours) ? hours : 0) * 60) + extra;
  if (!taskId) return { error: "Geçersiz istek." };
  if (!date) return { error: "Tarih gerekli." };
  if (!(minutes > 0 && minutes <= 1440)) return { error: "Süre 1 dakika ile 24 saat arasında olmalı." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("time_entries")
    .insert({ profile_id: user.id, task_id: taskId, entry_date: date, minutes, notes: textOrNull(formData, "notes") });
  if (error) return { error: describeDbError(error, "Süre yazılamadı.") };
  refresh(taskId);
}

// Sayaç: kişi başına aynı anda bir tane çalışır. Durunca süre kaydına yazılır.
export async function startTimer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  if (!taskId) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { error } = await supabase.from("task_timers").insert({ profile_id: user.id, task_id: taskId });
  if (error) {
    return { error: error.code === "23505" ? "Çalışan bir sayacınız var; önce onu durdurun." : describeDbError(error, "Sayaç başlatılamadı.") };
  }
  refresh(taskId);
  revalidatePath("/", "layout");
}

export async function stopTimer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stop_task_timer", { p_timer_id: id });
  if (error) return { error: describeDbError(error, "Sayaç durdurulamadı.") };
  refresh(uuidOrNull(formData, "task_id"));
  revalidatePath("/sureler");
  revalidatePath("/", "layout");
  return { success: `${data} dakika yazıldı.` };
}

export async function archiveTimeEntry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("time_entries").update({ archived_at: now() }).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Süre kaydı kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh(uuidOrNull(formData, "task_id"));
}

// --- Etiket ve tekrarlayan görev ---------------------------------------------

export async function saveLabel(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id) {
    const { data, error } = await supabase.from("labels").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Etiket kaldırılamadı.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const name = text(formData, "name");
  const color = text(formData, "color");
  if (!name) return { error: "Etiket adı gerekli." };
  const { error } = await supabase.from("labels").insert({ name, color: color in LABEL_COLORS ? color : "slate" });
  if (error) return { error: error.code === "23505" ? "Bu adla bir etiket zaten var." : describeDbError(error, "Etiket eklenemedi.") };
  refresh();
}

export async function saveTaskTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const id = uuidOrNull(formData, "id");
  if (id) {
    const { data, error } = await supabase.from("recurring_task_templates").update({ archived_at: now() }).eq("id", id).select("id");
    if (error) return { error: describeDbError(error, "Şablon kaldırılamadı.") };
    if (data.length === 0) return { error: NO_PERMISSION };
    refresh();
    return;
  }
  const title = text(formData, "title");
  const day = intOrNull(formData, "day_of_month") ?? 1;
  if (!title) return { error: "Başlık gerekli." };
  if (!(day >= 1 && day <= 28)) return { error: "Gün 1 ile 28 arasında olmalı." };
  const { data, error } = await supabase
    .from("recurring_task_templates")
    .insert({
      title,
      client_service_id: uuidOrNull(formData, "client_service_id"),
      priority: priorityOf(formData),
      day_of_month: day,
    })
    .select("id")
    .single();
  if (error) return { error: describeDbError(error, "Şablon eklenemedi.") };
  const assignee = uuidOrNull(formData, "assignee_id");
  if (assignee) {
    const { error: assignError } = await supabase
      .from("recurring_task_template_assignees")
      .insert({ template_id: data.id, profile_id: assignee });
    if (assignError) {
      refresh();
      return { error: `Şablon eklendi ama görevli yazılamadı: ${describeDbError(assignError, "bilinmeyen hata")}` };
    }
  }
  refresh();
}

export async function generateRecurringTasks(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const month = text(formData, "month");
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_recurring_tasks", { p_month: `${month}-01` });
  if (error) return { error: describeDbError(error, "Görevler üretilemedi.") };
  refresh();
  return { success: `${(data as { created: number }).created} görev üretildi.` };
}

// --- Rapor -------------------------------------------------------------------

export async function createReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const serviceId = uuidOrNull(formData, "client_service_id");
  const month = text(formData, "month");
  if (!serviceId) return { error: "Hizmet seçin." };
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Geçersiz ay." };
  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({ client_service_id: serviceId, period_month: `${month}-01` });
  if (error) {
    return { error: error.code === "23505" ? "Bu hizmetin bu ay için raporu zaten var." : describeDbError(error, "Rapor kaydı açılamadı.") };
  }
  refresh();
}

export async function updateReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const status = text(formData, "status");
  if (!id || !(status in REPORT_STATUS)) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reports")
    .update({
      status,
      link: textOrNull(formData, "link"),
      notes: textOrNull(formData, "notes"),
      ...(formData.get("intent") === "archive" ? { archived_at: now() } : {}),
    })
    .eq("id", id)
    .select("id");
  if (error) return { error: describeDbError(error, "Rapor güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  refresh();
}

// --- Hatırlatma --------------------------------------------------------------

export async function createReminder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const note = text(formData, "note");
  const date = dateOrNull(formData, "remind_on");
  if (!note) return { error: "Hatırlatma notu gerekli." };
  if (!date) return { error: "Tarih gerekli." };
  const supabase = await createClient();
  const { error } = await supabase.from("reminders").insert({
    profile_id: uuidOrNull(formData, "profile_id") ?? user.id,
    client_id: uuidOrNull(formData, "client_id"),
    client_service_id: uuidOrNull(formData, "client_service_id"),
    task_id: uuidOrNull(formData, "task_id"),
    remind_on: date,
    note,
  });
  if (error) return { error: describeDbError(error, "Hatırlatma kurulamadı.") };
  revalidatePath("/", "layout");
  return { success: "Hatırlatma kuruldu." };
}

// intent: "done" tamamlar, "archive" kaldırır, "snooze" bir gün erteler.
export async function updateReminder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const intent = text(formData, "intent");
  if (!id) return { error: "Geçersiz istek." };
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const values =
    intent === "archive"
      ? { archived_at: now() }
      : intent === "snooze"
        ? { remind_on: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(tomorrow) }
        : { done_at: now() };
  const supabase = await createClient();
  const { data, error } = await supabase.from("reminders").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Hatırlatma güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/", "layout");
}
