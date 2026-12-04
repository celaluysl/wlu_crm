import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { listActiveProfiles } from "@/features/clients/queries";
import { markNotificationsRead } from "@/features/notifications/actions";
import { listNotifications, listReminders } from "@/features/notifications/queries";
import { createReminder, updateReminder } from "@/features/tasks/actions";
import { requireUser } from "@/lib/auth/current-user";
import { formatDate, formatDateTime, today } from "@/lib/format";

export const metadata: Metadata = { title: "Bildirimler" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const [items, reminders, people] = await Promise.all([listNotifications(), listReminders(), listActiveProfiles()]);
  const unread = items.filter((item) => !item.read_at).length;
  const day = today();
  const mine = reminders.filter((r) => r.profileId === user.id);
  const due = mine.filter((r) => r.remindOn <= day);
  const upcoming = mine.filter((r) => r.remindOn > day);
  const forOthers = reminders.filter((r) => r.profileId !== user.id);
  const smallButton = "rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50";
  const reminderRow = (reminder: (typeof reminders)[number], late: boolean) => (
    <li key={reminder.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span>
        <span className={late ? "font-semibold text-slate-900" : "text-slate-800"}>{reminder.note}</span>
        <span className="block text-xs text-slate-500">
          <span className={late && reminder.remindOn < day ? "font-medium text-rose-700" : ""}>{formatDate(reminder.remindOn)}</span>
          {reminder.client ? (
            <>
              {" · "}
              <Link href={`/musteriler/${reminder.clientId}`} className="underline underline-offset-2 hover:text-slate-900">
                {reminder.client}
              </Link>
            </>
          ) : null}
          {reminder.task ? (
            <>
              {" · "}
              <Link href={`/gorevler/${reminder.taskId}`} className="underline underline-offset-2 hover:text-slate-900">
                {reminder.task}
              </Link>
            </>
          ) : null}
          {reminder.profileId !== user.id ? ` · ${reminder.target} için` : ""}
          {reminder.createdBy && reminder.createdBy !== user.id ? ` · ${reminder.author} kurdu` : ""}
        </span>
      </span>
      <ActionForm action={updateReminder} className="flex flex-wrap items-center gap-1.5">
        <input type="hidden" name="id" value={reminder.id} />
        <button type="submit" name="intent" value="done" className={`${smallButton} border-emerald-300 bg-emerald-50 text-emerald-800`}>
          Tamam
        </button>
        <button type="submit" name="intent" value="snooze" className={smallButton}>
          Yarına ertele
        </button>
        <button type="submit" name="intent" value="archive" className={smallButton}>
          Kaldır
        </button>
      </ActionForm>
    </li>
  );

  return (
    <>
      <PageHeader
        title="Bildirimler"
        description="Size verilen görevler, yorumlarda sizden bahsedilmesi ve günü gelen hatırlatmalar burada görünür."
      />
      <div className="mb-6 flex flex-col gap-6">
        <Card title={`Hatırlatmalar${due.length > 0 ? ` · ${due.length} tanesinin günü geldi` : ""}`} id="yeni-hatirlatma">
          {due.length === 0 && upcoming.length === 0 ? <Empty>Hatırlatmanız yok.</Empty> : null}
          {due.length > 0 ? <ul className="divide-y divide-slate-200 text-sm">{due.map((r) => reminderRow(r, true))}</ul> : null}
          {upcoming.length > 0 ? (
            <>
              <p className="mt-3 text-xs font-medium text-slate-500">Sıradakiler</p>
              <ul className="divide-y divide-slate-200 text-sm">{upcoming.map((r) => reminderRow(r, false))}</ul>
            </>
          ) : null}
          {forOthers.length > 0 ? (
            <>
              <p className="mt-3 text-xs font-medium text-slate-500">Başkalarına kurduklarım</p>
              <ul className="divide-y divide-slate-200 text-sm">{forOthers.map((r) => reminderRow(r, false))}</ul>
            </>
          ) : null}
          <ActionForm action={createReminder} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
            <Field id="note" label="Yeni hatırlatma" required />
            <Field id="remind_on" label="Tarih" type="date" defaultValue={day} required />
            <SelectField id="profile_id" label="Kime" options={people} defaultValue={user.id} />
            <SubmitButton size="sm" className="mb-1">
              Kur
            </SubmitButton>
          </ActionForm>
          <p className="mt-2 text-xs text-slate-500">
            Müşteriye ya da göreve bağlı hatırlatma, müşteri ve görev sayfalarından kurulur.
          </p>
        </Card>
      </div>
      <Card
        title={unread > 0 ? `${unread} okunmamış` : "Hepsi okundu"}
        aside={
          unread > 0 ? (
            <ActionForm action={markNotificationsRead}>
              <SubmitButton variant="secondary" size="sm">
                Hepsini okundu işaretle
              </SubmitButton>
            </ActionForm>
          ) : null
        }
      >
        {items.length === 0 ? <Empty>Bildirim yok.</Empty> : null}
        <ul className="divide-y divide-slate-200 text-sm">
          {items.map((item) => {
            // Bağlantı yalnızca uygulama içi adresse gösterilir.
            const href = item.link && item.link.startsWith("/") && !item.link.startsWith("//") ? item.link : null;
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className={item.read_at ? "text-slate-500" : "text-slate-900"}>
                  <span className={item.read_at ? "" : "font-semibold"}>{item.title}</span>
                  {item.body ? <span className="block">{item.body}</span> : null}
                  <span className="block text-xs text-slate-500">{formatDateTime(item.created_at)}</span>
                </span>
                <span className="flex items-center gap-2">
                  {href ? (
                    <Link href={href} className="text-sm underline underline-offset-4 hover:text-slate-900">
                      Aç
                    </Link>
                  ) : null}
                  {!item.read_at ? (
                    <ActionForm action={markNotificationsRead}>
                      <input type="hidden" name="id" value={item.id} />
                      <SubmitButton variant="ghost" size="sm">
                        Okundu
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
