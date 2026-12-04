import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/textarea-field";
import {
  addMember,
  addPause,
  addPrice,
  archivePrice,
  removeMember,
  saveHosting,
  updateClientService,
  updatePause,
} from "@/features/clients/actions";
import { getClientService, listActiveProfiles } from "@/features/clients/queries";
import { formatMinutes } from "@/features/tasks/labels";
import { listServiceTime } from "@/features/tasks/queries";
import { BILLING_PERIODS } from "@/features/settings/lists";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import {
  ACCOUNT_KIND_LABELS,
  BILLS_AT_OPTIONS,
  formatDate,
  formatMoney,
  formatPercent,
  paymentTermLabel,
  periodLabel,
  SERVICE_STATUS,
  today,
} from "@/lib/format";

export const metadata: Metadata = { title: "Hizmet" };

export default async function ClientServicePage({
  params,
}: {
  params: Promise<{ id: string; serviceId: string }>;
}) {
  const user = await requireUser();
  const { id: clientId, serviceId } = await params;
  if (!isUuid(clientId) || !isUuid(serviceId)) notFound();
  const month = today().slice(0, 7);
  const [prevYear, prevMonthIndex] = [Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1];
  const previousMonth =
    prevMonthIndex === 0 ? `${prevYear - 1}-12` : `${prevYear}-${String(prevMonthIndex).padStart(2, "0")}`;
  const [detail, profileOptions, timeNow, timeBefore] = await Promise.all([
    getClientService(serviceId),
    can(user, "clients.manage") ? listActiveProfiles() : Promise.resolve([]),
    listServiceTime(serviceId, month),
    listServiceTime(serviceId, previousMonth),
  ]);
  if (!detail || detail.service.client_id !== clientId) notFound();

  const { service, prices, members, pauses, hosting } = detail;
  const canManage = can(user, "clients.manage");
  const canSeePrices = can(user, "prices.view");
  const canPrice = can(user, "prices.manage");
  const canUninvoiced = can(user, "finance.uninvoiced");
  const profiles = profileOptions;
  const minutesNow = timeNow.reduce((sum, row) => sum + row.minutes, 0);
  const minutesBefore = timeBefore.reduce((sum, row) => sum + row.minutes, 0);
  const currentPrice = prices.find((price) => price.valid_from <= today()) ?? null;
  const status = SERVICE_STATUS[detail.status] ?? SERVICE_STATUS.active;
  const title = service.name || service.services?.name || "Hizmet";
  // Oran boş bırakılırsa uygulanacak olan: müşterinin özel oranı, yoksa katalogdaki oran.
  const defaultVat = service.clients?.default_vat_rate ?? service.services?.default_vat_rate ?? 20;
  const ids = (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="client_service_id" value={serviceId} />
    </>
  );

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/musteriler/${clientId}`} className="text-slate-600 underline-offset-4 hover:underline">
          ← {service.clients?.name ?? "Müşteri"}
        </Link>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <PageHeader
          title={title}
          description={`${periodLabel(service.billing_period, service.period_months)} · ${paymentTermLabel(service.bills_at, service.payment_due_days)} · ${formatDate(service.start_date)} – ${service.end_date ? formatDate(service.end_date) : "süresiz"}${service.is_white_label ? " · White-label" : ""}`}
        />
        <Badge className={`mt-1.5 ${status.className}`}>{status.label}</Badge>
        <Link
          href={`/musteriler/${clientId}/hizmetler/${serviceId}/seo`}
          className="mt-1 ml-auto rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          SEO takibi →
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {canSeePrices ? (
          <Card title="Fiyat geçmişi">
            {prices.length === 0 ? (
              <Empty>Henüz fiyat girilmemiş.</Empty>
            ) : (
              <ul className="divide-y divide-slate-200">
                {prices.map((price) => {
                  const gross = price.amount_includes_vat ? price.amount : price.amount * (1 + price.vat_rate / 100);
                  return (
                    <li key={price.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <div>
                        <p className="font-medium tabular-nums text-slate-900">
                          {formatMoney(price.amount, price.currency)}
                          {canUninvoiced ? (
                            <Badge className="ml-2 bg-slate-200 text-slate-700">{ACCOUNT_KIND_LABELS[price.account_kind]}</Badge>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(price.valid_from)} tarihinden itibaren
                          {price.account_kind === "invoiced"
                            ? ` · KDV ${formatPercent(price.vat_rate)} ${price.amount_includes_vat ? "dahil" : "hariç"} · KDV dahil ${formatMoney(gross, price.currency)}`
                            : ""}
                        </p>
                      </div>
                      {canPrice ? (
                        <ActionForm action={archivePrice}>
                          {ids}
                          <input type="hidden" name="id" value={price.id} />
                          <SubmitButton variant="ghost" size="sm">
                            Kaldır
                          </SubmitButton>
                        </ActionForm>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {canPrice ? (
              <ActionForm action={addPrice} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
                {ids}
                <p className="text-xs text-slate-500">
                  Fiyat değişince eski satır silinmez; yeni tarihli satır eklenir.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="valid_from" label="Geçerlilik başlangıcı" type="date" defaultValue={today()} required />
                  <Field id="amount" label="Tutar (KDV hariç)" inputMode="decimal" required />
                  <Field
                    id="vat_rate"
                    label="KDV oranı (%)"
                    inputMode="decimal"
                    placeholder={String(defaultVat)}
                    hint={`Boş bırakılırsa ${formatPercent(defaultVat)} uygulanır.`}
                  />
                  {canUninvoiced ? (
                    <SelectField
                      id="account_kind"
                      label="Hesap türü"
                      options={[
                        { value: "invoiced", label: "Faturalı" },
                        { value: "uninvoiced", label: "Faturasız (KDV yok)" },
                      ]}
                      defaultValue={prices[0]?.account_kind ?? "invoiced"}
                    />
                  ) : null}
                </div>
                <div>
                  <SubmitButton size="sm">Fiyat ekle</SubmitButton>
                </div>
              </ActionForm>
            ) : null}
          </Card>
        ) : null}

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
                    {canSeePrices && currentPrice && block.total > 0 && service.billing_period === "monthly"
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
          {can(user, "tasks.view") ? null : (
            <p className="mt-2 text-xs text-slate-500">Yalnızca kendi yazdığınız süreleri görürsünüz.</p>
          )}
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

        <Card title="Durdurma">
          {pauses.length === 0 ? <Empty>Bu hizmet hiç durdurulmamış.</Empty> : null}
          <ul className="divide-y divide-slate-200">
            {pauses.map((pause) => (
              <li key={pause.id} className="flex flex-wrap items-end justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="text-slate-900">
                    {formatDate(pause.paused_from)} – {pause.resumed_on ? formatDate(pause.resumed_on) : "sürüyor"}
                  </p>
                  {pause.reason ? <p className="text-xs text-slate-500">{pause.reason}</p> : null}
                </div>
                {canManage ? (
                  <ActionForm action={updatePause} className="flex flex-wrap items-end gap-2">
                    {ids}
                    <input type="hidden" name="id" value={pause.id} />
                    {!pause.resumed_on ? (
                      <>
                        <Field id={`resume-${pause.id}`} name="resumed_on" label="Yeniden başlama" type="date" defaultValue={today()} />
                        <SubmitButton variant="secondary" size="sm" className="mb-1">
                          Yeniden başlat
                        </SubmitButton>
                      </>
                    ) : null}
                    <Button type="submit" name="intent" value="archive" variant="ghost" size="sm" className="mb-1">
                      Kaydı kaldır
                    </Button>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
          {canManage ? (
            <ActionForm action={addPause} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
              {ids}
              <p className="text-xs text-slate-500">Durdurulan dönem için alacak üretilmez.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="paused_from" label="Durdurma tarihi" type="date" defaultValue={today()} required />
                <Field id="resumed_on" label="Yeniden başlama" type="date" hint="Belli değilse boş bırakın." />
                <Field id="reason" label="Neden" />
              </div>
              <div>
                <SubmitButton size="sm">Durdur</SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </Card>

        {service.services?.is_hosting ? (
          <Card title="Hosting bilgisi">
            {canManage ? (
              <ActionForm action={saveHosting} className="flex flex-col gap-3">
                {ids}
                {hosting ? <input type="hidden" name="id" value={hosting.id} /> : null}
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field id="domain" label="Alan adı" defaultValue={hosting?.domain ?? ""} required />
                  <Field id="provider" label="Sağlayıcı" defaultValue={hosting?.provider ?? ""} />
                  <Field id="renewal_date" label="Yenileme tarihi" type="date" defaultValue={hosting?.renewal_date ?? ""} />
                </div>
                <TextAreaField id="hosting_notes" name="notes" label="Not" defaultValue={hosting?.notes ?? ""} />
                <div>
                  <SubmitButton variant="secondary" size="sm">
                    Kaydet
                  </SubmitButton>
                </div>
              </ActionForm>
            ) : hosting ? (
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
          </Card>
        ) : null}

        <Card title="Hizmet bilgisi">
          {canManage ? (
            <ActionForm action={updateClientService} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={serviceId} />
              <input type="hidden" name="client_id" value={clientId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="name" label="Görünen ad" defaultValue={service.name ?? ""} hint={`Katalogdaki ad: ${service.services?.name ?? ""}`} />
                <SelectField id="owner_id" label="Sorumlu" options={profiles} placeholder="Seçilmedi" defaultValue={service.owner_id ?? ""} />
                <Field id="start_date" label="Başlangıç" type="date" defaultValue={service.start_date} required />
                <Field id="end_date" label="Bitiş" type="date" defaultValue={service.end_date ?? ""} />
                <SelectField id="billing_period" label="Dönem" options={BILLING_PERIODS} defaultValue={service.billing_period} />
                <Field id="period_months" label="Özel dönem (ay)" inputMode="numeric" defaultValue={service.period_months ?? ""} />
                <SelectField id="bills_at" label="Alacak ne zaman doğar" options={BILLS_AT_OPTIONS} defaultValue={service.bills_at} />
                <Field
                  id="payment_due_days"
                  label="Ödeme vadesi (gün)"
                  inputMode="numeric"
                  defaultValue={service.payment_due_days}
                  hint="Üretilecek alacakların vadesi buna göre yazılır."
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                  <input type="checkbox" name="report_required" defaultChecked={service.report_required} className="size-4 rounded border-slate-300" />
                  Aylık rapor gerekir
                </label>
                <Field
                  id="report_day"
                  label="Rapor günü (ayın kaçı)"
                  inputMode="numeric"
                  defaultValue={service.report_day ?? ""}
                  hint="1–28. Raporlar sayfasındaki takvim buna göre dizilir."
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="is_white_label" defaultChecked={service.is_white_label} className="size-4 rounded border-slate-300" />
                White-label (başka bir ajans adına yapılan iş)
              </label>
              <TextAreaField id="notes" label="Not" defaultValue={service.notes ?? ""} />
              <div className="flex gap-2">
                <SubmitButton variant="secondary" size="sm">
                  Kaydet
                </SubmitButton>
                <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                  Hizmeti arşivle
                </Button>
              </div>
            </ActionForm>
          ) : (
            <p className="whitespace-pre-wrap text-sm text-slate-700">{service.notes ?? "Not yok."}</p>
          )}
        </Card>
      </div>
    </>
  );
}
