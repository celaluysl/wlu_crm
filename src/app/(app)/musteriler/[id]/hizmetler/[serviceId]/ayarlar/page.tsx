import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/textarea-field";
import {
  addPause,
  addPrice,
  archivePrice,
  saveHosting,
  updateClientService,
  updatePause,
} from "@/features/clients/actions";
import { getClientService, listActiveProfiles } from "@/features/clients/queries";
import { ServiceHeader } from "@/features/clients/service-header";
import { getServiceHeader } from "@/features/clients/service-work";
import { BILLING_PERIODS } from "@/features/settings/lists";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import {
  ACCOUNT_KIND_LABELS,
  BILLS_AT_OPTIONS,
  formatDate,
  formatMoney,
  formatPercent,
  today,
} from "@/lib/format";

export const metadata: Metadata = { title: "Ücret ve ayarlar" };

export default async function ServiceSettingsPage({
  params,
}: {
  params: Promise<{ id: string; serviceId: string }>;
}) {
  const user = await requireUser();
  const { id: clientId, serviceId } = await params;
  if (!isUuid(clientId) || !isUuid(serviceId)) notFound();
  const [header, detail, profileOptions] = await Promise.all([
    getServiceHeader(serviceId),
    getClientService(serviceId),
    can(user, "clients.manage") ? listActiveProfiles() : Promise.resolve([]),
  ]);
  if (!header || !detail || detail.service.client_id !== clientId) notFound();

  const { service, prices, pauses, hosting } = detail;
  const canManage = can(user, "clients.manage");
  const canSeePrices = can(user, "prices.view");
  const canPrice = can(user, "prices.manage");
  const canUninvoiced = can(user, "finance.uninvoiced");
  const profiles = profileOptions;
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
      <ServiceHeader service={header} active="ayarlar" />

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
