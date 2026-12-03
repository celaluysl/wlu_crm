import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { markNotificationsRead } from "@/features/notifications/actions";
import { listNotifications } from "@/features/notifications/queries";
import { requireUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Bildirimler" };

export default async function NotificationsPage() {
  await requireUser();
  const items = await listNotifications();
  const unread = items.filter((item) => !item.read_at).length;

  return (
    <>
      <PageHeader title="Bildirimler" description="Size verilen görevler burada görünür. Son 100 bildirim listelenir." />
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
