import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateAiModel } from "@/features/settings/actions";
import { ModelPicker } from "@/features/settings/model-picker";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { aiEnabled, getContentModel, listAiModels } from "@/lib/ai-content";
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
  const [current, ready, models] = await Promise.all([getContentModel(), aiEnabled(), listAiModels()]);
  const currentModel = models?.find((m) => m.id === current);

  return (
    <>
      <PageHeader title="Ayarlar" description="İçerik taslağı üretirken kullanılan yapay zekâ modeli. Üretim OpenRouter üzerinden yapılır." />
      <SettingsNav />
      {!ready ? (
        <p className="mb-4 max-w-2xl rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          OpenRouter anahtarı girilmemiş; model seçilebilir ama taslak üretilemez. Anahtarı{" "}
          <Link href="/ayarlar/baglantilar" className="underline underline-offset-4">
            Bağlantılar
          </Link>{" "}
          sekmesinden girin.
        </p>
      ) : null}
      <section className="max-w-2xl rounded-lg border border-slate-200 p-4">
        <h2 className="mb-1 text-sm font-semibold text-slate-900">Model</h2>
        <p className="mb-3 text-xs text-slate-500">
          Şu an seçili: <span className="font-medium text-slate-700">{currentModel?.name ?? current}</span>. Seçim bir sonraki üretimden
          itibaren geçerlidir; her taslakta hangi modelle üretildiği yazar.
        </p>
        <ActionForm action={updateAiModel} className="flex flex-col gap-3">
          {models ? (
            <ModelPicker models={models} current={current} />
          ) : (
            <Field
              id="model"
              label="Model adı"
              defaultValue={current}
              spellCheck={false}
              autoComplete="off"
              hint="Model listesi OpenRouter'dan alınamadı. Adı openrouter.ai/models sayfasındaki gibi yazın (örnek: openai/gpt-5.5)."
              required
            />
          )}
          <div>
            <SubmitButton size="sm">Kaydet</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
