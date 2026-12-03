"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { dateOrNull, describeDbError, intOrNull, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { LABEL_COLORS, REPORT_STATUS, TASK_PRIORITY, TASK_STATUS } from "./labels";

const now = () => new Date().toISOString();

function refresh(taskId?: string | null) {
  revalidatePath("/gorevler");
  revalidatePath("/raporlar");
  if (taskId) revalidatePath(`/gorevler/${taskId}`);
}

const priorityOf = (formData: FormData) => {
  const value = text(formData, "priority");
  return value in TASK_PRIORITY ? value : "normal";
};

// --- Görev -------------------------------------------------------------------

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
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
  await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const profileId = uuidOrNull(formData, "profile_id");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!profileId) return { error: "Kişi seçin." };
  const supabase = await createClient();
  const { error } = await supabase.from("task_assignees").insert({ task_id: taskId, profile_id: profileId });
  if (error) return { error: error.code === "23505" ? "Bu kişi zaten görevli." : describeDbError(error, "Görevli eklenemedi.") };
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

export async function addComment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const taskId = uuidOrNull(formData, "task_id");
  const body = text(formData, "body");
  if (!taskId) return { error: "Geçersiz istek." };
  if (!body) return { error: "Yorum boş olamaz." };
  const supabase = await createClient();
  const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body });
  if (error) return { error: describeDbError(error, "Yorum eklenemedi.") };
  refresh(taskId);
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
