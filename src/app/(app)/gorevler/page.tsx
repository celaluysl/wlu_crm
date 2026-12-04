import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SummaryStrip } from "@/components/ui/summary";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { listActiveProfiles } from "@/features/clients/queries";
import { createTask, generateRecurringTasks, saveLabel, saveTaskTemplate } from "@/features/tasks/actions";
import {
  BOARD_COLUMNS,
  LABEL_COLOR_OPTIONS,
  LABEL_COLORS,
  TASK_PRIORITY,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS,
} from "@/features/tasks/labels";
import { listLabels, listServiceOptions, listTasks, listTaskTemplates } from "@/features/tasks/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, today } from "@/lib/format";

export const metadata: Metadata = { title: "Görevler" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ kapsam?: string }> }) {
  const user = await requireUser();
  const canManage = can(user, "tasks.manage");
  const param = (await searchParams).kapsam;
  const scope = param === "hepsi" ? "all" : param === "hafta" ? "week" : "mine";
  const [tasks, services, people, labels, templates] = await Promise.all([
    listTasks(),
    listServiceOptions(),
    listActiveProfiles(),
    listLabels(),
    can(user, "tasks.view") ? listTaskTemplates() : Promise.resolve([]),
  ]);
  const day = today();
  const weekEnd = new Date(Date.parse(day) + 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const mine = tasks.filter((t) => t.createdBy === user.id || t.assignees.some((a) => a.id === user.id));
  // "Haftam": gecikmiş olanlarla birlikte önümüzdeki 7 günde bitmesi gereken görevlerim.
  const shown =
    scope === "all"
      ? tasks
      : scope === "week"
        ? mine.filter((t) => t.status !== "done" && t.dueDate !== null && t.dueDate <= weekEnd)
        : mine;
  const openMine = mine.filter((t) => t.status !== "done");
  const unassigned = tasks.filter((t) => t.status !== "done" && t.assignees.length === 0).length;
  const month = day.slice(0, 7);
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${active ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700 hover:bg-slate-50"}`;

  return (
    <>
      <PageHeader title="Görevler" description="Bana verilen ve benim açtığım görevler. Biten görevler 14 gün sonra panodan düşer." />
      <SummaryStrip
        items={[
          { label: "Açık görevim", value: String(openMine.length), href: "/gorevler" },
          {
            label: "Gecikmiş",
            value: String(openMine.filter((t) => t.dueDate !== null && t.dueDate < day).length),
            tone: openMine.some((t) => t.dueDate !== null && t.dueDate < day) ? "bad" : undefined,
            href: "/gorevler?kapsam=hafta",
          },
          { label: "Bugün teslim", value: String(openMine.filter((t) => t.dueDate === day).length), href: "/gorevler?kapsam=hafta" },
          {
            label: "Görevlisi olmayan (görebildiklerim)",
            value: String(unassigned),
            tone: unassigned > 0 ? "warn" : undefined,
            href: "/gorevler?kapsam=hepsi",
          },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href="/gorevler" className={tab(scope === "mine")}>
          Benim görevlerim
        </Link>
        <Link href="/gorevler?kapsam=hafta" className={tab(scope === "week")}>
          Haftam
        </Link>
        <Link href="/gorevler?kapsam=hepsi" className={tab(scope === "all")}>
          Görebildiğim bütün görevler
        </Link>
      </div>

      <div className="flex flex-col gap-6">
        <Card title="Yeni görev" id="yeni-gorev">
          <ActionForm action={createTask} className="flex flex-wrap items-end gap-2">
            <Field id="title" label="Başlık" required />
            <SelectField id="client_service_id" label="Hizmet" options={services} placeholder="Hizmete bağlı değil" />
            <SelectField id="assignee_id" label="Görevli" options={people} placeholder="Seçilmedi" defaultValue={user.id} />
            <Field id="due_date" label="Bitiş tarihi" type="date" />
            <SelectField id="priority" label="Öncelik" options={TASK_PRIORITY_OPTIONS} defaultValue="normal" />
            <SubmitButton size="sm" className="mb-1">
              Görev aç
            </SubmitButton>
          </ActionForm>
        </Card>

        <div className="grid gap-4 lg:grid-cols-4">
          {BOARD_COLUMNS.map((status) => {
            const column = shown.filter((t) => t.status === status);
            return (
              <section key={status} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <h2 className="mb-3 text-sm font-semibold text-slate-900">
                  {TASK_STATUS[status].label} <span className="font-normal text-slate-500">({column.length})</span>
                </h2>
                {column.length === 0 ? <Empty>Görev yok.</Empty> : null}
                <ul className="flex flex-col gap-2">
                  {column.map((task) => {
                    const overdue = task.dueDate !== null && task.dueDate < day && status !== "done";
                    return (
                      <li key={task.id}>
                        <Link href={`/gorevler/${task.id}`} className="block rounded-md border border-slate-200 bg-white p-2.5 text-sm hover:border-slate-400">
                          <span className="font-medium text-slate-900">{task.title}</span>
                          {task.client ? (
                            <span className="block text-xs text-slate-500">
                              {task.client}
                              {task.service ? ` · ${task.service}` : ""}
                            </span>
                          ) : null}
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                            {task.priority === "high" || task.priority === "urgent" ? (
                              <Badge className={TASK_PRIORITY[task.priority].className}>{TASK_PRIORITY[task.priority].label}</Badge>
                            ) : null}
                            {task.labels.map((label) => (
                              <Badge key={label.name} className={LABEL_COLORS[label.color]?.className}>
                                {label.name}
                              </Badge>
                            ))}
                            {task.dueDate ? (
                              <span className={overdue ? "font-medium text-rose-700" : "text-slate-500"}>{formatDate(task.dueDate)}</span>
                            ) : null}
                            {task.checklistTotal > 0 ? (
                              <span className="text-slate-500">
                                {task.checklistDone}/{task.checklistTotal}
                              </span>
                            ) : null}
                          </span>
                          {task.assignees.length > 0 ? (
                            <span className="mt-1 block text-xs text-slate-500">{task.assignees.map((a) => a.name).join(", ")}</span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        {canManage ? (
          <>
            <Card title="Tekrarlayan görevler">
              <p className="mb-3 text-xs text-slate-500">
                Her şablon ayda bir görev üretir. Aynı ay için ikinci kez üretilmez; düğmeye yeniden basmak zararsızdır.
              </p>
              <ActionForm action={generateRecurringTasks} className="mb-3">
                <input type="hidden" name="month" value={month} />
                <SubmitButton size="sm">Bu ayın görevlerini üret</SubmitButton>
              </ActionForm>
              {templates.length === 0 ? <Empty>Şablon yok.</Empty> : null}
              <ul className="divide-y divide-slate-200 text-sm">
                {templates.map((template) => (
                  <li key={template.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-slate-900">{template.title}</span>
                      <span className="block text-xs text-slate-500">
                        {template.target} · her ayın {template.day}. günü
                        {template.assignees.length > 0 ? ` · ${template.assignees.join(", ")}` : ""}
                      </span>
                    </span>
                    <ActionForm action={saveTaskTemplate}>
                      <input type="hidden" name="id" value={template.id} />
                      <SubmitButton variant="ghost" size="sm">
                        Kaldır
                      </SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
              <ActionForm action={saveTaskTemplate} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
                <Field id="t_title" name="title" label="Yeni şablon" required />
                <SelectField id="t_service" name="client_service_id" label="Hizmet" options={services} placeholder="Genel" />
                <SelectField id="t_assignee" name="assignee_id" label="Görevli" options={people} placeholder="Seçilmedi" />
                <Field id="t_day" name="day_of_month" label="Ayın günü" inputMode="numeric" defaultValue={1} />
                <SelectField id="t_priority" name="priority" label="Öncelik" options={TASK_PRIORITY_OPTIONS} defaultValue="normal" />
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            </Card>

            <Card title="Etiketler">
              <ul className="mb-3 flex flex-wrap gap-2">
                {labels.map((label) => (
                  <li key={label.id} className="flex items-center gap-1">
                    <Badge className={LABEL_COLORS[label.color]?.className}>{label.name}</Badge>
                    <ActionForm action={saveLabel}>
                      <input type="hidden" name="id" value={label.id} />
                      <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label={`${label.name} etiketini kaldır`}>
                        ×
                      </button>
                    </ActionForm>
                  </li>
                ))}
              </ul>
              <ActionForm action={saveLabel} className="flex flex-wrap items-end gap-2">
                <Field id="l_name" name="name" label="Yeni etiket" required />
                <SelectField id="l_color" name="color" label="Renk" options={LABEL_COLOR_OPTIONS} defaultValue="slate" />
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            </Card>
          </>
        ) : null}
      </div>
    </>
  );
}
