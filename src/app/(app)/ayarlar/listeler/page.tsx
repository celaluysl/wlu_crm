import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { createListItem, updateListItem } from "@/features/settings/actions";
import { LISTS, STAGE_OUTCOMES, type ListKey } from "@/features/settings/lists";
import { listItems } from "@/features/settings/queries";
import { NoPermission, SettingsNav } from "@/features/settings/settings-nav";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Listeler" };

const inputClass =
  "h-9 min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900";

export default async function ListsPage() {
  const user = await requireUser();
  if (!can(user, "settings.manage")) {
    return (
      <>
        <PageHeader title="Ayarlar" />
        <NoPermission />
      </>
    );
  }

  const keys = Object.keys(LISTS) as ListKey[];
  const lists = await Promise.all(keys.map(async (key) => ({ key, items: await listItems(key) })));

  return (
    <>
      <PageHeader title="Ayarlar" description="Formlardaki seçenekler buradan yönetilir." />
      <SettingsNav />
      <div className="grid gap-6 xl:grid-cols-2">
        {lists.map(({ key, items }) => (
          <section key={key} aria-labelledby={`${key}-title`} className="rounded-lg border border-slate-200 p-4">
            <h2 id={`${key}-title`} className="text-sm font-semibold text-slate-900">
              {LISTS[key].title}
            </h2>
            <p className="mt-0.5 mb-3 text-xs text-slate-500">{LISTS[key].hint}</p>

            {items.length === 0 ? <p className="mb-3 text-sm text-slate-500">Henüz kayıt yok.</p> : null}
            <ul className="mb-4 flex flex-col gap-2">
              {items.map((item) => (
                <li key={item.id}>
                  <ActionForm action={updateListItem} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="list" value={key} />
                    <input type="hidden" name="id" value={item.id} />
                    <input
                      name="name"
                      defaultValue={item.name}
                      aria-label="Ad"
                      required
                      className={`${inputClass} flex-1`}
                    />
                    <input
                      name="sort_order"
                      type="number"
                      defaultValue={item.sortOrder}
                      aria-label={`${item.name} sırası`}
                      className={`${inputClass} w-20`}
                    />
                    {key === "lead_stages" ? (
                      <span className="w-24 text-xs text-slate-500">
                        {STAGE_OUTCOMES.find((o) => o.value === item.outcome)?.label}
                      </span>
                    ) : null}
                    <SubmitButton variant="secondary" size="sm">
                      Kaydet
                    </SubmitButton>
                    <Button type="submit" name="intent" value="archive" variant="ghost" size="sm">
                      Arşivle
                    </Button>
                  </ActionForm>
                </li>
              ))}
            </ul>

            <ActionForm action={createListItem} className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <input type="hidden" name="list" value={key} />
              <input name="name" aria-label={`Yeni: ${LISTS[key].title}`} placeholder="Yeni ad" required className={`${inputClass} flex-1`} />
              {key === "lead_stages" ? (
                <select name="outcome" aria-label="Aşamanın anlamı" defaultValue="open" className={inputClass}>
                  {STAGE_OUTCOMES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : null}
              <SubmitButton size="sm">Ekle</SubmitButton>
            </ActionForm>
          </section>
        ))}
      </div>
    </>
  );
}
