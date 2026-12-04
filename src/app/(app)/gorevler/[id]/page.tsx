import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/textarea-field";
import { FilesCard } from "@/features/files/files-card";
import { listActiveProfiles } from "@/features/clients/queries";
import {
  addAssignee,
  addChecklistItem,
  addComment,
  addTaskLabel,
  addTimeEntry,
  archiveTask,
  archiveTimeEntry,
  createReminder,
  removeTaskPart,
  setTaskStatus,
  startTimer,
  stopTimer,
  toggleChecklistItem,
  updateTask,
} from "@/features/tasks/actions";
import {
  formatMinutes,
  LABEL_COLORS,
  TASK_PRIORITY,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS,
  TASK_STATUS_OPTIONS,
} from "@/features/tasks/labels";
import { getRunningTimer } from "@/features/notifications/queries";
import { getTask, listLabels, listServiceOptions } from "@/features/tasks/queries";
import { Elapsed } from "@/features/tasks/timer-chip";
import { requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import { formatDate, formatDateTime, today } from "@/lib/format";

export const metadata: Metadata = { title: "Görev" };

const NEXT_STATUS: Record<string, { status: string; label: string }[]> = {
  todo: [{ status: "in_progress", label: "Başla" }],
  in_progress: [
    { status: "review", label: "Kontrole gönder" },
    { status: "done", label: "Bitir" },
  ],
  review: [
    { status: "done", label: "Bitir" },
    { status: "in_progress", label: "Geri gönder" },
  ],
  done: [{ status: "todo", label: "Yeniden aç" }],
  cancelled: [{ status: "todo", label: "Yeniden aç" }],
};

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [task, services, people, labels, timer] = await Promise.all([
    getTask(id),
    listServiceOptions(),
    listActiveProfiles(),
    listLabels(),
    getRunningTimer(),
  ]);
  if (!task) notFound();
  const status = TASK_STATUS[task.status] ?? TASK_STATUS.todo;
  const freeLabels = labels.filter((l) => !task.labels.some((tl) => tl.label_id === l.id));
  const freePeople = people.filter((p) => !task.assignees.some((a) => a.profileId === p.value));
  const totalMinutes = task.times.reduce((sum, t) => sum + t.minutes, 0);
  const done = task.checklist.filter((item) => item.is_done).length;

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/gorevler" className="text-slate-500 hover:text-slate-900">
          ← Görevler
        </Link>
      </p>
      <PageHeader
        title={task.title}
        description={[task.clients?.name, task.service, `açan ${task.creatorName || "sistem"}`, formatDate(task.created_at)].filter(Boolean).join(" · ")}
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge className={status.className}>{status.label}</Badge>
        <Badge className={TASK_PRIORITY[task.priority]?.className}>{TASK_PRIORITY[task.priority]?.label}</Badge>
        {task.due_date ? (
          <span className={`text-sm ${task.due_date < today() && task.status !== "done" ? "font-medium text-rose-700" : "text-slate-600"}`}>
            Bitiş: {formatDate(task.due_date)}
          </span>
        ) : null}
        {task.archived_at ? <Badge>Arşivde</Badge> : null}
        {(NEXT_STATUS[task.status] ?? []).map((next) => (
          <ActionForm key={next.status} action={setTaskStatus}>
            <input type="hidden" name="id" value={task.id} />
            <input type="hidden" name="status" value={next.status} />
            <SubmitButton size="sm" variant={next.status === "done" ? "primary" : "secondary"}>
              {next.label}
            </SubmitButton>
          </ActionForm>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card title={`Kontrol listesi${task.checklist.length > 0 ? ` (${done}/${task.checklist.length})` : ""}`}>
            <ul className="flex flex-col gap-1.5 text-sm">
              {task.checklist.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2">
                  <ActionForm action={toggleChecklistItem} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="task_id" value={task.id} />
                    <input type="hidden" name="is_done" value={item.is_done ? "false" : "true"} />
                    <button
                      type="submit"
                      aria-label={item.is_done ? `${item.title}: yapılmadı işaretle` : `${item.title}: yapıldı işaretle`}
                      className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${item.is_done ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-400 bg-white"}`}
                    >
                      {item.is_done ? "✓" : ""}
                    </button>
                    <span className={item.is_done ? "text-slate-400 line-through" : "text-slate-800"}>{item.title}</span>
                  </ActionForm>
                  <ActionForm action={removeTaskPart}>
                    <input type="hidden" name="table" value="task_checklist_items" />
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="task_id" value={task.id} />
                    <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label={`${item.title} maddesini kaldır`}>
                      ×
                    </button>
                  </ActionForm>
                </li>
              ))}
            </ul>
            <ActionForm action={addChecklistItem} className="mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="task_id" value={task.id} />
              <input type="hidden" name="position" value={task.checklist.length + 1} />
              <Field id="checklist_title" name="title" label="Yeni madde" required />
              <SubmitButton variant="secondary" size="sm" className="mb-1">
                Ekle
              </SubmitButton>
            </ActionForm>
          </Card>

          <Card title={`Yorumlar (${task.comments.length})`}>
            {task.comments.length === 0 ? <Empty>Henüz yorum yok.</Empty> : null}
            <ul className="flex flex-col gap-3 text-sm">
              {task.comments.map((comment) => (
                <li key={comment.id} className="rounded-md bg-slate-50 p-2.5">
                  <p className="text-xs text-slate-500">
                    {comment.author} · {formatDateTime(comment.createdAt)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800">{comment.body}</p>
                </li>
              ))}
            </ul>
            <ActionForm action={addComment} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="task_id" value={task.id} />
              <TextAreaField id="body" label="Yorum yaz" required />
              <p className="text-xs text-slate-500">Birinden bahsetmek için @Ad yazın; o kişiye bildirim gider.</p>
              <div>
                <SubmitButton size="sm">Gönder</SubmitButton>
              </div>
            </ActionForm>
          </Card>

          <FilesCard user={user} entityTable="tasks" entityId={task.id} />

          <Card title="Görevi düzenle">
            <ActionForm action={updateTask} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={task.id} />
              <div className="sm:col-span-2">
                <Field id="title" label="Başlık" defaultValue={task.title} required />
              </div>
              <div className="sm:col-span-2">
                <TextAreaField id="description" label="Açıklama" defaultValue={task.description ?? ""} />
              </div>
              <SelectField
                id="client_service_id"
                label="Hizmet"
                options={services}
                placeholder="Hizmete bağlı değil"
                defaultValue={task.client_service_id ?? ""}
              />
              <Field id="due_date" label="Bitiş tarihi" type="date" defaultValue={task.due_date ?? ""} />
              <SelectField id="priority" label="Öncelik" options={TASK_PRIORITY_OPTIONS} defaultValue={task.priority} />
              <SelectField id="status" label="Durum" options={TASK_STATUS_OPTIONS} defaultValue={task.status} />
              <div className="sm:col-span-2">
                <SubmitButton size="sm">Kaydet</SubmitButton>
              </div>
            </ActionForm>
            {!task.archived_at ? (
              <ActionForm action={archiveTask} className="mt-4 border-t border-slate-200 pt-3">
                <input type="hidden" name="id" value={task.id} />
                <SubmitButton variant="ghost" size="sm">
                  Görevi arşivle
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card title="Görevliler">
            {task.assignees.length === 0 ? <Empty>Görevli yok.</Empty> : null}
            <ul className="flex flex-col gap-1.5 text-sm">
              {task.assignees.map((assignee) => (
                <li key={assignee.id} className="flex items-center justify-between gap-2">
                  <span className="text-slate-800">{assignee.name}</span>
                  <ActionForm action={removeTaskPart}>
                    <input type="hidden" name="table" value="task_assignees" />
                    <input type="hidden" name="id" value={assignee.id} />
                    <input type="hidden" name="task_id" value={task.id} />
                    <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label={`${assignee.name} görevliliğini kaldır`}>
                      ×
                    </button>
                  </ActionForm>
                </li>
              ))}
            </ul>
            {freePeople.length > 0 ? (
              <ActionForm action={addAssignee} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="task_id" value={task.id} />
                <SelectField id="profile_id" label="Görevli ekle" options={freePeople} placeholder="Seçin" required />
                <SubmitButton variant="secondary" size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            ) : null}
          </Card>

          <Card title="Etiketler">
            <ul className="flex flex-wrap gap-2">
              {task.labels.map((item) => (
                <li key={item.id} className="flex items-center gap-1">
                  <Badge className={LABEL_COLORS[item.labels?.color ?? "slate"]?.className}>{item.labels?.name}</Badge>
                  <ActionForm action={removeTaskPart}>
                    <input type="hidden" name="table" value="task_labels" />
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="task_id" value={task.id} />
                    <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label={`${item.labels?.name} etiketini çıkar`}>
                      ×
                    </button>
                  </ActionForm>
                </li>
              ))}
            </ul>
            {freeLabels.length > 0 ? (
              <ActionForm action={addTaskLabel} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="task_id" value={task.id} />
                <SelectField
                  id="label_id"
                  label="Etiket tak"
                  options={freeLabels.map((l) => ({ value: l.id, label: l.name }))}
                  placeholder="Seçin"
                  required
                />
                <SubmitButton variant="secondary" size="sm" className="mb-1">
                  Tak
                </SubmitButton>
              </ActionForm>
            ) : task.labels.length === 0 ? (
              <Empty>Etiket tanımlı değil.</Empty>
            ) : null}
          </Card>

          <Card title={`Çalışılan süre${totalMinutes > 0 ? ` · ${formatMinutes(totalMinutes)}` : ""}`}>
            <ul className="flex flex-col gap-1.5 text-sm">
              {task.times.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">
                    {formatDate(entry.date)} · {entry.name} · {formatMinutes(entry.minutes)}
                    {entry.notes ? <span className="block text-xs text-slate-500">{entry.notes}</span> : null}
                  </span>
                  {entry.profileId === user.id ? (
                    <ActionForm action={archiveTimeEntry}>
                      <input type="hidden" name="id" value={entry.id} />
                      <input type="hidden" name="task_id" value={task.id} />
                      <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label="Süre kaydını kaldır">
                        ×
                      </button>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
              {timer?.taskId === task.id ? (
                <ActionForm action={stopTimer} className="flex flex-wrap items-center justify-between gap-2">
                  <input type="hidden" name="id" value={timer.id} />
                  <input type="hidden" name="task_id" value={task.id} />
                  <span className="text-sm text-emerald-800">
                    Sayaç çalışıyor · <Elapsed startedAt={timer.startedAt} />
                  </span>
                  <SubmitButton size="sm">Durdur ve kaydet</SubmitButton>
                </ActionForm>
              ) : timer ? (
                <p className="text-xs text-slate-600">
                  Sayacınız başka bir görevde çalışıyor:{" "}
                  <Link href={`/gorevler/${timer.taskId}`} className="underline underline-offset-2 hover:text-slate-900">
                    {timer.title}
                  </Link>
                  . Önce onu durdurun.
                </p>
              ) : (
                <ActionForm action={startTimer} className="flex flex-wrap items-center justify-between gap-2">
                  <input type="hidden" name="task_id" value={task.id} />
                  <span className="text-xs text-slate-600">Çalışmaya başlarken sayacı açın; durdurunca süre kendiliğinden yazılır.</span>
                  <SubmitButton variant="secondary" size="sm">
                    Sayacı başlat
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
            <ActionForm action={addTimeEntry} className="mt-3 grid grid-cols-2 gap-2">
              <input type="hidden" name="task_id" value={task.id} />
              <Field id="entry_date" label="Tarih" type="date" defaultValue={today()} required />
              <Field id="hours" label="Saat" inputMode="decimal" placeholder="1,5" required />
              <div className="col-span-2">
                <Field id="time_notes" name="notes" label="Not" />
              </div>
              <div className="col-span-2">
                <SubmitButton variant="secondary" size="sm">
                  Süre yaz
                </SubmitButton>
              </div>
            </ActionForm>
          </Card>

          <Card title="Hatırlatma kur">
            <ActionForm action={createReminder} className="grid grid-cols-2 gap-2">
              <input type="hidden" name="task_id" value={task.id} />
              <Field id="remind_on" label="Tarih" type="date" defaultValue={today()} required />
              <SelectField id="reminder_profile" name="profile_id" label="Kime" options={people} defaultValue={user.id} />
              <div className="col-span-2">
                <Field id="reminder_note" name="note" label="Not" defaultValue={task.title} required />
              </div>
              <div className="col-span-2">
                <SubmitButton variant="secondary" size="sm">
                  Hatırlat
                </SubmitButton>
              </div>
            </ActionForm>
            <p className="mt-2 text-xs text-slate-500">Günü gelince Bildirimler sayfasında görünür.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
