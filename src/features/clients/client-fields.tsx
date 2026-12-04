import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TextAreaField } from "@/components/ui/textarea-field";
import type { Tables } from "@/lib/supabase/database.types";

type Option = { value: string; label: string };

const LEVELS = [
  { value: "A", label: "A" },
  { value: "B", label: "B" },
  { value: "C", label: "C" },
];

export function ClientFields({
  client,
  types,
  sources,
  owners,
}: {
  client?: Tables<"clients">;
  types: Option[];
  sources: Option[];
  owners: Option[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field id="name" label="Müşteri adı" defaultValue={client?.name} required />
      <Field id="legal_name" label="Unvan" defaultValue={client?.legal_name ?? ""} />
      <SelectField id="owner_id" label="Sorumlu" options={owners} placeholder="Seçilmedi" defaultValue={client?.owner_id ?? ""} />
      <Field id="tax_office" label="Vergi dairesi" defaultValue={client?.tax_office ?? ""} />
      <Field id="tax_number" label="Vergi / TC no" defaultValue={client?.tax_number ?? ""} />
      <Field
        id="default_vat_rate"
        label="Özel KDV oranı (%)"
        inputMode="decimal"
        defaultValue={client?.default_vat_rate ?? ""}
        hint="Boşsa hizmetin katalogdaki oranı geçerlidir."
      />
      <SelectField id="client_type_id" label="Tür" options={types} placeholder="Seçilmedi" defaultValue={client?.client_type_id ?? ""} />
      <SelectField id="client_source_id" label="Kaynak" options={sources} placeholder="Seçilmedi" defaultValue={client?.client_source_id ?? ""} />
      <SelectField id="level" label="Seviye" options={LEVELS} placeholder="Seçilmedi" defaultValue={client?.level ?? ""} />
      <Field id="sector" label="Sektör" defaultValue={client?.sector ?? ""} />
      <Field id="email" label="E-posta" type="email" defaultValue={client?.email ?? ""} />
      <Field id="phone" label="Telefon" defaultValue={client?.phone ?? ""} />
      <div className="sm:col-span-2">
        <Field id="address" label="Adres" defaultValue={client?.address ?? ""} />
      </div>
      <div className="sm:col-span-2 lg:col-span-3">
        <TextAreaField id="notes" label="Not" defaultValue={client?.notes ?? ""} />
      </div>
    </div>
  );
}
