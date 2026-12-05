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
  addClientService,
  addContact,
  addInteraction,
  archiveInteraction,
  updateClientRecord,
  updateContact,
} from "@/features/clients/actions";
import { ClientFields } from "@/features/clients/client-fields";
import {
  clientCompleteness,
  getClient,
  listActiveProfiles,
  listCatalog,
  listClientServices,
  listContacts,
  listInteractions,
} from "@/features/clients/queries";
import { FilesCard } from "@/features/files/files-card";
import { PortalCard } from "@/features/portal/portal-card";
import { VaultCard } from "@/features/vault/vault-card";
import { createReminder } from "@/features/tasks/actions";
import { TASK_STATUS } from "@/features/tasks/labels";
import { listClientTasks } from "@/features/tasks/queries";
import { BILLING_PERIODS } from "@/features/settings/lists";
import { listItems } from "@/features/settings/queries";
import { can, requireUser } from "@/lib/auth/current-user";
import { isUuid } from "@/lib/forms";
import {
  ACCOUNT_KIND_LABELS,
  BILLS_AT_OPTIONS,
  formatDate,
  formatMoney,
  formatPercent,
  periodLabel,
  SERVICE_STATUS,
  today,
} from "@/lib/format";

export const metadata: Metadata = { title: "Müşteri" };

const INTERACTION_KINDS = [
  { value: "meeting", label: "Toplantı" },
  { value: "call", label: "Telefon" },
  { value: "email", label: "E-posta" },
  { value: "other", label: "Diğer" },
];

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const canManage = can(user, "clients.manage");
  const canPrice = can(user, "prices.manage");
  const canUninvoiced = can(user, "finance.uninvoiced");

  // Hepsi birlikte istenir; müşteri yoksa ötekiler boş döner.
  const [client, contacts, services, types, sources, owners, catalog, tasks, interactions] = await Promise.all([
    getClient(id),
    listContacts(id),
    listClientServices(id),
    listItems("client_types"),
    listItems("client_sources"),
    listActiveProfiles(),
    canManage ? listCatalog() : Promise.resolve([]),
    listClientTasks(id),
    listInteractions(id),
  ]);
  if (!client) notFound();
  const completeness = clientCompleteness({ ...client, contactCount: contacts.length, serviceCount: services.length });
  const toOptions = (items: { id: string; name: string }[]) => items.map((i) => ({ value: i.id, label: i.name }));

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/musteriler" className="text-slate-600 underline-offset-4 hover:underline">
          ← Müşteriler
        </Link>
      </p>
      <PageHeader
        title={client.name}
        description={
          [client.legal_name, client.level ? `${client.level} seviye` : null, client.sector].filter(Boolean).join(" · ") || undefined
        }
      />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href={`/musteriler/${id}/denetim`} className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50">
          Site denetimi →
        </Link>
        <Link href={`/musteriler/${id}/icerik`} className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50">
          İçerik taslakları →
        </Link>
      </div>
      <div className="mb-6 rounded-lg border border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-slate-900">Kart doluluğu %{completeness.percent}</span>
          <span className="text-xs text-slate-500">
            {completeness.missing.length === 0 ? "Bütün bilgiler girilmiş." : `Eksik: ${completeness.missing.join(", ")}`}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="presentation">
          <div
            className={`h-full rounded-full ${completeness.percent >= 80 ? "bg-emerald-600" : completeness.percent >= 50 ? "bg-amber-500" : "bg-rose-500"}`}
            style={{ width: `${completeness.percent}%` }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <Card title={`Hizmetler (${services.length})`}>
          {services.length === 0 ? (
            <Empty>Bu müşterinin henüz hizmeti yok.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Hizmet</th>
                    <th className="py-2 pr-3 font-medium">Durum</th>
                    <th className="py-2 pr-3 font-medium">Dönem</th>
                    <th className="py-2 pr-3 font-medium">Başlangıç</th>
                    <th className="py-2 pr-3 font-medium">Sorumlu</th>
                    <th className="py-2 text-right font-medium">Fiyat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {services.map((service) => {
                    const status = SERVICE_STATUS[service.status] ?? SERVICE_STATUS.active;
                    return (
                      <tr key={service.id}>
                        <td className="py-2 pr-3">
                          <Link
                            href={`/musteriler/${id}/hizmetler/${service.id}`}
                            className="font-medium text-slate-900 underline-offset-4 hover:underline"
                          >
                            {service.name}
                          </Link>
                          {service.type && service.type !== service.name ? (
                            <span className="block text-xs text-slate-500">{service.type}</span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge className={status.className}>{status.label}</Badge>
                        </td>
                        <td className="py-2 pr-3 text-slate-700">{periodLabel(service.billingPeriod, service.periodMonths)}</td>
                        <td className="py-2 pr-3 text-slate-700">{formatDate(service.startDate)}</td>
                        <td className="py-2 pr-3 text-slate-700">{service.owner ?? "—"}</td>
                        <td className="py-2 text-right tabular-nums">
                          {service.price ? (
                            <>
                              {formatMoney(service.price.amount, service.price.currency ?? "TRY")}
                              {canUninvoiced && service.price.account_kind === "uninvoiced" ? (
                                <span className="ml-1.5 text-xs text-slate-500">{ACCOUNT_KIND_LABELS.uninvoiced}</span>
                              ) : null}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {canManage ? (
            <details className="mt-4 border-t border-slate-200 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-900">Hizmet ekle</summary>
              {catalog.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">
                  Önce{" "}
                  <Link href="/ayarlar/hizmetler" className="underline">
                    hizmet kataloğuna
                  </Link>{" "}
                  hizmet ekleyin.
                </p>
              ) : (
                <ActionForm action={addClientService} className="mt-3 flex flex-col gap-3">
                  <input type="hidden" name="client_id" value={id} />
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <SelectField
                      id="service_id"
                      label="Hizmet"
                      options={catalog.map((s) => ({ value: s.id, label: s.name }))}
                      placeholder="Seçin"
                      required
                    />
                    <Field id="svc_name" name="name" label="Görünen ad" hint="Boşsa katalogdaki ad kullanılır." />
                    <Field id="start_date" label="Başlangıç" type="date" defaultValue={today()} required />
                    <Field id="end_date" label="Bitiş" type="date" />
                    <SelectField id="billing_period" label="Dönem" options={BILLING_PERIODS} defaultValue="monthly" />
                    <Field id="period_months" label="Özel dönem (ay)" inputMode="numeric" hint="Yalnızca dönem Özel ise." />
                    <SelectField id="bills_at" label="Alacak ne zaman doğar" options={BILLS_AT_OPTIONS} defaultValue="period_start" />
                    <Field id="payment_due_days" label="Ödeme vadesi (gün)" inputMode="numeric" defaultValue="0" hint="Alacağın vadesi buna göre yazılır." />
                    <SelectField id="svc_owner" name="owner_id" label="Sorumlu" options={owners} placeholder="Seçilmedi" />
                    {canPrice ? (
                      <Field
                        id="amount"
                        label="Tutar (KDV hariç)"
                        inputMode="decimal"
                        hint={
                          client.default_vat_rate !== null
                            ? `Bu müşteride KDV ${formatPercent(client.default_vat_rate)} uygulanır.`
                            : "Boş bırakılırsa fiyat sonra girilir."
                        }
                      />
                    ) : null}
                    {canPrice && canUninvoiced ? (
                      <SelectField
                        id="account_kind"
                        label="Hesap türü"
                        options={[
                          { value: "invoiced", label: "Faturalı" },
                          { value: "uninvoiced", label: "Faturasız" },
                        ]}
                        defaultValue="invoiced"
                      />
                    ) : null}
                  </div>
                  <div>
                    <SubmitButton>Hizmeti ekle</SubmitButton>
                  </div>
                </ActionForm>
              )}
            </details>
          ) : null}
        </Card>

        <Card
          title={`Açık görevler (${tasks.length})`}
          aside={
            <Link href="/gorevler?kapsam=hepsi" className="text-xs text-slate-500 hover:text-slate-900">
              Görev panosu →
            </Link>
          }
        >
          {tasks.length === 0 ? <Empty>Bu müşteri için açık görev yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {tasks.map((task) => (
              <li key={task.id}>
                <Link href={`/gorevler/${task.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50">
                  <span>
                    <span className="font-medium text-slate-900">{task.title}</span>
                    {task.assignees.length > 0 ? <span className="block text-xs text-slate-500">{task.assignees.join(", ")}</span> : null}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs">
                    <Badge className={TASK_STATUS[task.status]?.className}>{TASK_STATUS[task.status]?.label}</Badge>
                    {task.dueDate ? (
                      <span className={task.dueDate < today() ? "font-medium text-rose-700" : "text-slate-500"}>{formatDate(task.dueDate)}</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={`Görüşmeler (${interactions.length})`}>
          {interactions.length === 0 ? <Empty>Henüz görüşme kaydı yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {interactions.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="text-xs text-slate-500">
                    {formatDate(item.occurredOn)} · {INTERACTION_KINDS.find((k) => k.value === item.kind)?.label ?? item.kind} · {item.person}
                  </span>
                  <span className="block whitespace-pre-wrap text-slate-800">{item.summary}</span>
                  {item.nextStep ? <span className="block text-xs text-slate-600">Sonraki adım: {item.nextStep}</span> : null}
                </span>
                {canManage || item.createdBy === user.id ? (
                  <ActionForm action={archiveInteraction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="client_id" value={id} />
                    <button type="submit" className="text-xs text-slate-400 hover:text-slate-900" aria-label="Görüşme kaydını kaldır">
                      Kaldır
                    </button>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>
          <ActionForm action={addInteraction} className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3">
            <input type="hidden" name="client_id" value={id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField id="interaction_kind" name="kind" label="Tür" options={INTERACTION_KINDS} defaultValue="meeting" />
              <Field id="occurred_on" label="Tarih" type="date" defaultValue={today()} required />
              <SelectField id="interaction_profile" name="profile_id" label="Kim görüştü" options={owners} defaultValue={user.id} />
            </div>
            <TextAreaField id="summary" label="Ne konuşuldu" required />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Field id="next_step" label="Sonraki adım" />
              </div>
              <Field id="follow_up_on" label="Hatırlatma tarihi" type="date" hint="Girilirse görüşen kişiye hatırlatma kurulur." />
            </div>
            <div>
              <SubmitButton size="sm">Görüşmeyi kaydet</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card title="Hatırlatma kur">
          <ActionForm action={createReminder} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="client_id" value={id} />
            <Field id="reminder_note" name="note" label="Not" required />
            <Field id="remind_on" label="Tarih" type="date" defaultValue={today()} required />
            <SelectField id="reminder_profile" name="profile_id" label="Kime" options={owners} defaultValue={user.id} />
            <SubmitButton variant="secondary" size="sm" className="mb-1">
              Hatırlat
            </SubmitButton>
          </ActionForm>
        </Card>

        <Card title={`Yetkililer (${contacts.length})`}>
          {contacts.length === 0 ? <Empty>Yetkili eklenmemiş.</Empty> : null}
          <ul className="flex flex-col gap-3">
            {contacts.map((contact) =>
              canManage ? (
                <li key={contact.id}>
                  <ActionForm action={updateContact} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={contact.id} />
                    <input type="hidden" name="client_id" value={id} />
                    <Field id={`c-${contact.id}-name`} name="full_name" label="Ad soyad" defaultValue={contact.full_name} required />
                    <Field id={`c-${contact.id}-title`} name="title" label="Görev" defaultValue={contact.title ?? ""} />
                    <Field id={`c-${contact.id}-email`} name="email" label="E-posta" type="email" defaultValue={contact.email ?? ""} />
                    <Field id={`c-${contact.id}-phone`} name="phone" label="Telefon" defaultValue={contact.phone ?? ""} />
                    <label className="flex h-10 items-center gap-2 text-sm">
                      <input type="checkbox" name="is_primary" defaultChecked={contact.is_primary} className="size-4" />
                      Ana yetkili
                    </label>
                    <SubmitButton variant="secondary" size="sm" className="mb-1">
                      Kaydet
                    </SubmitButton>
                    <Button type="submit" name="intent" value="archive" variant="ghost" size="sm" className="mb-1">
                      Arşivle
                    </Button>
                  </ActionForm>
                </li>
              ) : (
                <li key={contact.id} className="text-sm">
                  <span className="font-medium text-slate-900">{contact.full_name}</span>
                  {contact.is_primary ? <Badge className="ml-2 bg-slate-200 text-slate-700">Ana yetkili</Badge> : null}
                  <p className="text-slate-600">
                    {[contact.title, contact.phone, contact.email].filter(Boolean).join(" · ") || "—"}
                  </p>
                </li>
              ),
            )}
          </ul>
          {canManage ? (
            <details className="mt-4 border-t border-slate-200 pt-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-900">Yetkili ekle</summary>
              <ActionForm action={addContact} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="client_id" value={id} />
                <Field id="new-contact-name" name="full_name" label="Ad soyad" required />
                <Field id="new-contact-title" name="title" label="Görev" />
                <Field id="new-contact-email" name="email" label="E-posta" type="email" />
                <Field id="new-contact-phone" name="phone" label="Telefon" />
                <label className="flex h-10 items-center gap-2 text-sm">
                  <input type="checkbox" name="is_primary" className="size-4" />
                  Ana yetkili
                </label>
                <SubmitButton size="sm" className="mb-1">
                  Ekle
                </SubmitButton>
              </ActionForm>
            </details>
          ) : null}
        </Card>

        <VaultCard user={user} clientId={id} />

        <PortalCard user={user} clientId={id} />

        <FilesCard user={user} entityTable="clients" entityId={id} />

        <Card title="Müşteri bilgisi">
          {canManage ? (
            <ActionForm action={updateClientRecord} className="flex flex-col gap-4">
              <input type="hidden" name="id" value={id} />
              <ClientFields client={client} types={toOptions(types)} sources={toOptions(sources)} owners={owners} />
              <div className="flex gap-2">
                <SubmitButton variant="secondary">Kaydet</SubmitButton>
                <Button type="submit" name="intent" value="archive" variant="ghost">
                  Müşteriyi arşivle
                </Button>
              </div>
            </ActionForm>
          ) : (
            <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
              <dt className="text-slate-500">Telefon</dt>
              <dd>{client.phone ?? "—"}</dd>
              <dt className="text-slate-500">E-posta</dt>
              <dd>{client.email ?? "—"}</dd>
              <dt className="text-slate-500">Adres</dt>
              <dd>{client.address ?? "—"}</dd>
              <dt className="text-slate-500">Not</dt>
              <dd className="whitespace-pre-wrap">{client.notes ?? "—"}</dd>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}
