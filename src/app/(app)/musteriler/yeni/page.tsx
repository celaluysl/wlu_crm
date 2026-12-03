import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClientRecord } from "@/features/clients/actions";
import { ClientFields } from "@/features/clients/client-fields";
import { listActiveProfiles } from "@/features/clients/queries";
import { listItems } from "@/features/settings/queries";
import { requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Yeni müşteri" };

export default async function NewClientPage() {
  await requireUser();
  const [types, sources, owners] = await Promise.all([
    listItems("client_types"),
    listItems("client_sources"),
    listActiveProfiles(),
  ]);
  const toOptions = (items: { id: string; name: string }[]) => items.map((i) => ({ value: i.id, label: i.name }));

  return (
    <>
      <PageHeader title="Yeni müşteri" />
      <ActionForm action={createClientRecord} className="flex max-w-5xl flex-col gap-4">
        <ClientFields types={toOptions(types)} sources={toOptions(sources)} owners={owners} />
        <div>
          <SubmitButton>Müşteriyi kaydet</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
