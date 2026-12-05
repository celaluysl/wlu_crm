import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateAiModel } from "@/features/settings/actions";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { AI_MODELS, aiEnabled, getContentModel } from "@/lib/ai-content";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Yapay zekâ" };

export default async function AiSettingsPage() {
  const user = await requireUser();
  if (!can(user, "settings.manage")) {
    return (
      <>
        <PageHeader title="Ayarlar" />
        <NoPermission />
      </>
    );
  }
  const [current, ready] = await Promise.all([getContentModel(), aiEnabled()]);

  return (
    <>
      <PageHeader title="Ayarlar" description="İçerik taslağı üretirken kullanılan yapay zekâ modeli." />
      <SettingsNav />
      {!ready ? (
        <p className="mb-4 max-w-2xl rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Anthropic anahtarı girilmemiş; model seçilebilir ama taslak üretilemez. Anahtarı Bağlantılar sekmesinden girin.
        </p>
      ) : null}
      <section className="max-w-2xl rounded-lg border border-slate-200 p-4">
        <h2 className="mb-1 text-sm font-semibold text-slate-900">Model</h2>
        <p className="mb-3 text-xs text-slate-500">
          Fiyatlar milyon token başına girdi / çıktı ücretidir; bir blog yazısı kabaca birkaç bin token tutar. Seçim bir sonraki
          üretimden itibaren geçerlidir; her taslakta hangi modelle üretildiği yazar.
        </p>
        <ActionForm action={updateAiModel} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Model</legend>
            {AI_MODELS.map((model) => (
              <label key={model.value} className="flex items-start gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm has-checked:border-slate-900">
                <input type="radio" name="model" value={model.value} defaultChecked={model.value === current} className="mt-1 size-4" />
                <span>
                  <span className="font-medium text-slate-900">{model.label}</span>
                  <span className="block text-xs text-slate-500">{model.note}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <SubmitButton size="sm">Kaydet</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
