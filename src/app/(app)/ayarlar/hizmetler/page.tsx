import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createService, updateService } from "@/features/settings/actions";
import { BILLING_PERIODS } from "@/features/settings/lists";
import { listItems, listServices } from "@/features/settings/queries";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Hizmet kataloğu" };

type Service = Awaited<ReturnType<typeof listServices>>[number];

function ServiceFields({
  prefix,
  service,
  categories,
}: {
  prefix: string;
  service?: Service;
  categories: { value: string; label: string }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field id={`${prefix}-name`} name="name" label="Hizmet adı" defaultValue={service?.name} required />
      <SelectField
        id={`${prefix}-category`}
        name="category_id"
        label="Kategori"
        options={categories}
        placeholder="Kategorisiz"
        defaultValue={service?.category_id ?? ""}
      />
      <SelectField
        id={`${prefix}-period`}
        name="default_billing_period"
        label="Varsayılan dönem"
        options={BILLING_PERIODS}
        defaultValue={service?.default_billing_period ?? "monthly"}
      />
      <Field
        id={`${prefix}-vat`}
        name="default_vat_rate"
        label="KDV oranı (%)"
        inputMode="decimal"
        defaultValue={service?.default_vat_rate ?? 20}
        required
      />
      <div className="sm:col-span-2">
        <Field id={`${prefix}-description`} name="description" label="Açıklama" defaultValue={service?.description ?? ""} />
      </div>
      <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-slate-800">
        <input type="checkbox" name="is_seo" defaultChecked={service?.is_seo} className="size-4" />
        SEO hizmeti (kelime, backlink, denetim sekmeleri)
      </label>
      <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-slate-800">
        <input type="checkbox" name="is_hosting" defaultChecked={service?.is_hosting} className="size-4" />
        Hosting hizmeti
      </label>
    </div>
  );
}

export default async function ServicesPage() {
  const user = await requireUser();
  if (!can(user, "settings.manage")) {
    return (
      <>
        <PageHeader title="Ayarlar" />
        <NoPermission />
      </>
    );
  }

  const [services, categoryItems] = await Promise.all([listServices(), listItems("service_categories")]);
  const categories = categoryItems.map((c) => ({ value: c.id, label: c.name }));

  return (
    <>
      <PageHeader title="Ayarlar" description="Müşterilere satılan hizmetler. Teklif ve hizmet kayıtları buradan seçilir." />
      <SettingsNav />

      <section aria-labelledby="new-service" className="mb-6 rounded-lg border border-slate-200 p-4">
        <h2 id="new-service" className="mb-3 text-sm font-semibold text-slate-900">
          Yeni hizmet
        </h2>
        <ActionForm action={createService} className="flex flex-col gap-3">
          <ServiceFields prefix="new" categories={categories} />
          <div>
            <SubmitButton>Hizmet ekle</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <h2 className="mb-3 text-sm font-semibold text-slate-900">Katalog ({services.length})</h2>
      {services.length === 0 ? <p className="text-sm text-slate-500">Henüz hizmet yok.</p> : null}
      <ul className="flex flex-col gap-3">
        {services.map((service) => (
          <li key={service.id} className="rounded-lg border border-slate-200 p-4">
            <ActionForm action={updateService} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={service.id} />
              <ServiceFields prefix={service.id} service={service} categories={categories} />
              <div className="flex gap-2">
                <SubmitButton variant="secondary" size="sm">
                  Kaydet
                </SubmitButton>
                <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                  Arşivle
                </Button>
              </div>
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
