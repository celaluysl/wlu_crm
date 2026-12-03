import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { monthLabel, monthParam } from "@/features/finance/labels";
import { MonthNav } from "@/features/finance/month-nav";
import { createReport, updateReport } from "@/features/tasks/actions";
import { REPORT_STATUS, REPORT_STATUS_OPTIONS } from "@/features/tasks/labels";
import { listReports, listServiceOptions } from "@/features/tasks/queries";
import { requireUser } from "@/lib/auth/current-user";
import { formatDate, today } from "@/lib/format";

export const metadata: Metadata = { title: "Raporlar" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ ay?: string }> }) {
  await requireUser();
  const month = monthParam((await searchParams).ay, today());
  const [reports, services] = await Promise.all([listReports(month), listServiceOptions()]);
  const missing = services.filter((s) => !reports.some((r) => r.serviceId === s.value));
  const sent = reports.filter((r) => r.status === "sent").length;
  const inputClass = "h-8 rounded border border-slate-300 bg-white px-2 text-xs";

  return (
    <>
      <PageHeader title="Raporlar" description="Müşteriye gönderilen aylık raporların takibi: hangi hizmetin raporu hangi durumda." />
      <MonthNav path="/raporlar" month={month} />

      <div className="flex flex-col gap-6">
        <Card title={`${monthLabel(month)} · ${sent}/${reports.length} gönderildi`}>
          {missing.length > 0 ? (
            <ActionForm action={createReport} className="mb-4 flex flex-wrap items-end gap-2 border-b border-slate-200 pb-4">
              <input type="hidden" name="month" value={month} />
              <SelectField id="client_service_id" label="Rapor takibi aç" options={missing} placeholder="Hizmet seçin" required />
              <SubmitButton size="sm" className="mb-1">
                Ekle
              </SubmitButton>
            </ActionForm>
          ) : null}
          {reports.length === 0 ? <Empty>Bu ay için rapor kaydı yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {reports.map((report) => {
              const status = REPORT_STATUS[report.status] ?? REPORT_STATUS.pending;
              return (
                <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium text-slate-900">{report.client}</span>
                    <span className="text-slate-600"> · {report.service}</span>
                    <Badge className={`ml-2 ${status.className}`}>{status.label}</Badge>
                    <span className="block text-xs text-slate-500">
                      {report.sentAt ? `${formatDate(report.sentAt)} tarihinde gönderildi` : "Henüz gönderilmedi"}
                      {report.notes ? ` · ${report.notes}` : ""}
                      {report.link ? (
                        <>
                          {" · "}
                          <a href={report.link} target="_blank" rel="noreferrer" className="underline hover:text-slate-900">
                            Raporu aç
                          </a>
                        </>
                      ) : null}
                    </span>
                  </span>
                  <ActionForm action={updateReport} className="flex flex-wrap items-center justify-end gap-1.5">
                    <input type="hidden" name="id" value={report.id} />
                    <select name="status" defaultValue={report.status} aria-label={`${report.client} rapor durumu`} className={inputClass}>
                      {REPORT_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <input name="link" type="url" defaultValue={report.link ?? ""} placeholder="Rapor bağlantısı" aria-label="Rapor bağlantısı" className={`${inputClass} w-40`} />
                    <input name="notes" defaultValue={report.notes ?? ""} placeholder="Not" aria-label="Not" className={`${inputClass} w-32`} />
                    <SubmitButton variant="secondary" size="sm">
                      Kaydet
                    </SubmitButton>
                    <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                      Kaldır
                    </Button>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
