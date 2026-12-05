import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { SummaryStrip, type SummaryItem } from "@/components/ui/summary";
import { addMember, removeMember } from "@/features/clients/actions";
import { getClientService, listActiveProfiles } from "@/features/clients/queries";
import { ServiceHeader } from "@/features/clients/service-header";
import { getServiceHeader, listServiceReports, listServiceTasks } from "@/features/clients/service-work";
import { monthLabel } from "@/features/finance/labels";
import { listKeywords } from "@/features/seo/queries";
import { createTask } from "@/features/tasks/actions";
import { formatMinutes, REPORT_STATUS, TASK_PRIORITY, TASK_STATUS } from "@/features/tasks/labels";
import { listServiceTime } from "@/features/tasks/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDate, formatMoney, today } from "@/lib/format";
import { isUuid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Hizmet" };

export default async function ServiceOverviewPage({ params }: { params: Promise<{ id: string; serviceId: string }> }) {
  const user = await requireUser();
  const { id: clientId, serviceId } = await params;
  if (!isUuid(clientId) || !isUuid(serviceId)) notFound();
  const header = await getServiceHeader(serviceId);
  if (!header || header.clientId !== clientId) notFound();

  const day = today();
  const month = day.slice(0, 7);
  const [year, monthNo] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
  const previousMonth = monthNo === 1 ? `${year - 1}-12` : `${year}-${String(monthNo - 1).padStart(2, "0")}`;
  const canManage = can(user, "clients.manage");
  const canSeePrices = can(user, "prices.view");
  const supabase = await createClient();
  const [detail, tasks, reports, timeNow, timeBefore, profiles, keywords, audit] = await Promise.all([
    getClientService(serviceId),
    listServiceTasks(serviceId),
    listServiceReports(serviceId),
    listServiceTime(serviceId, month),
    listServiceTime(serviceId, previousMonth),
    listActiveProfiles(),
    header.isSeo ? listKeywords(serviceId) : Promise.resolve([]),
    header.isSeo
      ? supabase
          .from("site_audits")
          .select("score, pages_checked, url, created_at")
          .eq("client_id", clientId)
          .is("archived_at", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (!detail) notFound();
  if (audit.error) throw new Error(audit.error.message);
  const { members, prices, hosting } = detail;
  const base = `/musteriler/${clientId}/hizmetler/${serviceId}`;
  const minutesNow = timeNow.reduce((sum, row) => sum + row.minutes, 0);
  const minutesBefore = timeBefore.reduce((sum, row) => sum + row.minutes, 0);
  const currentPrice = prices.find((price) => price.valid_from <= day) ?? null;
  const overdue = tasks.filter((t) => t.dueDate && t.dueDate < day).length;
  const thisReport = reports.find((r) => r.period_month.slice(0, 7) === month) ?? null;
  const ranked = keywords.filter((k) => k.position !== null);
  const average = ranked.length > 0 ? ranked.reduce((sum, k) => sum + (k.position as number), 0) / ranked.length : null;
  const lastCheck = keywords.map((k) => k.checkedOn).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
  const movers = [...keywords].filter((k) => k.change !== null && k.change !== 0).sort((a, b) => Math.abs(b.change as number) - Math.abs(a.change as number));
  const best = [...ranked].sort((a, b) => (a.position as number) - (b.position as number)).slice(0, 8);
  const ids = (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="client_service_id" value={serviceId} />
    </>
  );

  const summary: SummaryItem[] = [
    {
      label: overdue > 0 ? `Açık görev · ${overdue} gecikmiş` : "Açık görev",
      value: String(tasks.length),
      tone: overdue > 0 ? "bad" : undefined,
    },
    { label: "Bu ay çalışılan süre", value: minutesNow > 0 ? formatMinutes(minutesNow) : "—" },
    ...(header.reportRequired
      ? [
          {
            label: `${monthLabel(month)} raporu`,
            value: thisReport ? (REPORT_STATUS[thisReport.status]?.label ?? thisReport.status) : "Açılmadı",
            tone: thisReport?.status === "sent" ? ("good" as const) : ("warn" as const),
            href: "/raporlar",
          },
        ]
      : []),
    ...(header.isSeo
      ? [
          { label: "Anahtar kelime · ilk 10’da", value: `${keywords.length} · ${ranked.filter((k) => (k.position as number) <= 10).length}`, href: `${base}/seo` },
          {
            label: lastCheck ? `Ortalama sıra · ${formatDate(lastCheck)}` : "Ortalama sıra",
            value: average === null ? "—" : average.toFixed(1).replace(".", ","),
            href: `${base}/seo`,
          },
          {
            label: audit.data ? `Site denetimi · ${formatDate(audit.data.created_at)}` : "Site denetimi",
            value: audit.data?.score != null ? `${audit.data.score}/100` : "Yapılmadı",
            tone: audit.data?.score == null ? undefined : audit.data.score >= 80 ? ("good" as const) : audit.data.score >= 60 ? ("warn" as const) : ("bad" as const),
            href: `${base}/denetim`,
          },
        ]
      : []),
    ...(canSeePrices && currentPrice ? [{ label: "Güncel ücret (KDV hariç)", value: formatMoney(currentPrice.amount, currentPrice.currency), href: `${base}/ayarlar` }] : []),
  ];

  return (
    <>
      <ServiceHeader service={header} active="ozet" />
      <SummaryStrip items={summary} />

      <div className="grid gap-6 xl:grid-cols-2">
        {header.isSeo ? (
          <Card title="Sıralar">
            {keywords.length === 0 ? (
              <Empty>
                Henüz anahtar kelime yok.{" "}
                <Link href={`${base}/seo`} className="underline underline-offset-4">
                  Kelime ekleyin
                </Link>
                .
              </Empty>
            ) : ranked.length === 0 ? (
              <Empty>
                {keywords.length} kelime var ama sıra girilmemiş.{" "}
                <Link href={`${base}/seo`} className="underline underline-offset-4">
                  Sıra girin
                </Link>
                .
              </Empty>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-medium text-slate-500">En iyi sıralar</p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {best.map((k) => (
                      <li key={k.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-slate-700">{k.keyword}</span>
                        <span className="font-semibold tabular-nums text-slate-900">{k.position}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium text-slate-500">Son ölçümde en çok değişenler</p>
                  {movers.length === 0 ? <p className="text-sm text-slate-400">Değişim yok ya da tek ölçüm var.</p> : null}
                  <ul className="flex flex-col gap-1 text-sm">
                    {movers.slice(0, 8).map((k) => (
                      <li key={k.id} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-slate-700">{k.keyword}</span>
                        <span className={`tabular-nums ${(k.change as number) > 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {(k.change as number) > 0 ? `▲ ${k.change}` : `▼ ${-(k.change as number)}`} → {k.position ?? "100+"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            <p className="mt-3 border-t border-slate-200 pt-3 text-sm">
              <Link href={`${base}/seo`} className="font-medium text-slate-900 underline underline-offset-4">
                Kelimeler ve sıra girişi →
              </Link>
            </p>
          </Card>
        ) : null}

        <Card title={`Açık görevler (${tasks.length})`}>
          {tasks.length === 0 ? <Empty>Bu hizmette açık görev yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {tasks.slice(0, 12).map((task) => {
              const status = TASK_STATUS[task.status] ?? TASK_STATUS.todo;
              const late = Boolean(task.dueDate && task.dueDate < day);
              return (
                <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <Link href={`/gorevler/${task.id}`} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                      {task.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {task.assignees.join(", ") || "Görevli yok"}
                      {task.priority === "high" || task.priority === "urgent" ? ` · ${TASK_PRIORITY[task.priority].label}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs tabular-nums ${late ? "font-medium text-rose-700" : "text-slate-500"}`}>
                      {task.dueDate ? formatDate(task.dueDate) : "tarihsiz"}
                    </span>
                    <Badge className={status.className}>{status.label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
          {tasks.length > 12 ? (
            <p className="mt-2 text-xs text-slate-500">
              {tasks.length - 12} görev daha var.{" "}
              <Link href="/gorevler" className="underline underline-offset-4">
                Görevler sayfası
              </Link>
            </p>
          ) : null}
          <ActionForm action={createTask} className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
            <input type="hidden" name="client_service_id" value={serviceId} />
            <div className="min-w-48 flex-1">
              <Field id="title" label="Yeni görev" placeholder="Ne yapılacak?" required />
            </div>
            <Field id="due_date" label="Bitiş" type="date" />
            <SelectField id="assignee_id" label="Görevli" options={profiles} placeholder="Seçilmedi" />
            <SubmitButton size="sm" className="mb-1">
              Ekle
            </SubmitButton>
          </ActionForm>
        </Card>

        <Card title="Raporlar">
          {!header.reportRequired ? (
            <p className="mb-2 text-xs text-slate-500">
              Bu hizmet için aylık rapor istenmiyor.{" "}
              <Link href={`${base}/ayarlar`} className="underline underline-offset-4">
                Ayarlardan açılır
              </Link>
              .
            </p>
          ) : null}
          {reports.length === 0 ? <Empty>Bu hizmet için rapor kaydı yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {reports.map((report) => {
              const status = REPORT_STATUS[report.status] ?? REPORT_STATUS.pending;
              return (
                <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium text-slate-900">{monthLabel(report.period_month.slice(0, 7))}</span>
                  <span className="flex items-center gap-3 text-xs text-slate-500">
                    {report.sent_at ? `${formatDate(report.sent_at)} gönderildi` : null}
                    {report.link && /^https?:\/\//i.test(report.link) ? (
                      <a href={report.link} target="_blank" rel="noreferrer noopener" className="font-medium text-slate-900 underline underline-offset-4">
                        Aç
                      </a>
                    ) : null}
                    <Badge className={status.className}>{status.label}</Badge>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 border-t border-slate-200 pt-3 text-sm">
            <Link href="/raporlar" className="font-medium text-slate-900 underline underline-offset-4">
              Rapor takvimi →
            </Link>
          </p>
        </Card>

        <Card title={`Çalışılan süre · bu ay ${formatMinutes(minutesNow)}`}>
          {timeNow.length === 0 && timeBefore.length === 0 ? (
            <Empty>Bu hizmete bu ay ve geçen ay süre yazılmamış. Süre, görev sayfasından ya da sayaçla yazılır.</Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { label: "Bu ay", rows: timeNow, total: minutesNow },
                { label: "Geçen ay", rows: timeBefore, total: minutesBefore },
              ].map((block) => (
                <div key={block.label}>
                  <p className="mb-1 text-xs font-medium text-slate-500">
                    {block.label} · {formatMinutes(block.total)}
                    {canSeePrices && currentPrice && block.total > 0 && header.billingPeriod === "monthly"
                      ? ` · saat başına ${formatMoney(currentPrice.amount / (block.total / 60), currentPrice.currency)}`
                      : ""}
                  </p>
                  {block.rows.length === 0 ? <p className="text-sm text-slate-400">—</p> : null}
                  <ul className="flex flex-col gap-1 text-sm">
                    {block.rows.map((row) => (
                      <li key={row.name} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700">{row.name}</span>
                        <span className="tabular-nums text-slate-900">{formatMinutes(row.minutes)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {can(user, "tasks.view") ? null : <p className="mt-2 text-xs text-slate-500">Yalnızca kendi yazdığınız süreleri görürsünüz.</p>}
        </Card>

        <Card title={`Ekip (${members.length})`}>
          {members.length === 0 ? <Empty>Bu hizmete kimse atanmamış.</Empty> : null}
          <ul className="flex flex-wrap gap-2">
            {members.map((member) => (
              <li key={member.id}>
                {canManage ? (
                  <ActionForm action={removeMember} className="flex flex-wrap items-center">
                    {ids}
                    <input type="hidden" name="id" value={member.id} />
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 py-0.5 pr-1 pl-2.5 text-sm">
                      {member.name}
                      <button
                        type="submit"
                        aria-label={`${member.name} kişisini ekipten çıkar`}
                        className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                      >
                        ×
                      </button>
                    </span>
                  </ActionForm>
                ) : (
                  <span className="inline-flex rounded-full border border-slate-300 px-2.5 py-0.5 text-sm">{member.name}</span>
                )}
              </li>
            ))}
          </ul>
          {canManage ? (
            <ActionForm action={addMember} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
              {ids}
              <SelectField
                id="profile_id"
                label="Kişi ekle"
                options={profiles.filter((p) => !members.some((m) => m.profileId === p.value))}
                placeholder="Seçin"
                required
              />
              <SubmitButton size="sm" className="mb-1">
                Ekle
              </SubmitButton>
            </ActionForm>
          ) : null}
        </Card>

        {header.isHosting ? (
          <Card title="Hosting">
            {hosting ? (
              <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
                <dt className="text-slate-500">Alan adı</dt>
                <dd>{hosting.domain}</dd>
                <dt className="text-slate-500">Sağlayıcı</dt>
                <dd>{hosting.provider ?? "—"}</dd>
                <dt className="text-slate-500">Yenileme</dt>
                <dd>{formatDate(hosting.renewal_date)}</dd>
              </dl>
            ) : (
              <Empty>Hosting bilgisi girilmemiş.</Empty>
            )}
            <p className="mt-3 border-t border-slate-200 pt-3 text-sm">
              <Link href={`${base}/ayarlar`} className="font-medium text-slate-900 underline underline-offset-4">
                Hosting bilgisini düzenle →
              </Link>
            </p>
          </Card>
        ) : null}
      </div>
    </>
  );
}
