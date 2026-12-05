import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/textarea-field";
import { getClient, listClientServices } from "@/features/clients/queries";
import { createDraft, updateDraft } from "@/features/content/actions";
import { aiEnabled, CONTENT_KINDS } from "@/lib/ai-content";
import { can, requireUser } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "İçerik taslakları" };
// Yapay zekâ taslağı uzun sürebilir.
export const maxDuration = 300;

export default async function ContentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [client, services, draftRows] = await Promise.all([
    getClient(id),
    listClientServices(id),
    supabase
      .from("content_drafts")
      .select("id, kind, topic, keyword, body, model, input_tokens, output_tokens, created_at, updated_at, creator:profiles!content_drafts_created_by_fkey(full_name, email)")
      .eq("client_id", id)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (!client) notFound();
  if (draftRows.error) throw new Error(draftRows.error.message);
  const drafts = draftRows.data;
  const canAi = can(user, "ai.use");
  const ready = aiEnabled();
  const kindLabel = (kind: string) => CONTENT_KINDS.find((k) => k.value === kind)?.label ?? kind;
  const serviceOptions = services.map((s) => ({ value: s.id, label: s.name }));
  const fields = (prefix: string) => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SelectField id={`${prefix}_kind`} name="kind" label="Tür" options={CONTENT_KINDS} defaultValue="blog" />
      <div className="lg:col-span-2">
        <Field id={`${prefix}_topic`} name="topic" label="Konu" placeholder="Depo kiralarken nelere dikkat edilir" required />
      </div>
      <Field id={`${prefix}_keyword`} name="keyword" label="Hedef ifade" placeholder="depo kiralama" />
      <SelectField id={`${prefix}_service`} name="client_service_id" label="Hizmet" options={serviceOptions} placeholder="Seçilmedi" />
    </div>
  );

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/musteriler/${id}`} className="text-slate-600 underline-offset-4 hover:underline">
          ← {client.name}
        </Link>
      </p>
      <PageHeader title="İçerik taslakları" description="Müşteri için hazırlanan yazı taslakları. Taslak yayınlanmaz; editör okuyup düzeltir." />
      <div className="flex flex-col gap-6">
        {canAi ? (
          <Card title="Yapay zekâ ile taslak üret">
            {ready ? (
              <ActionForm action={createDraft} className="flex flex-col gap-3">
                <input type="hidden" name="client_id" value={id} />
                <input type="hidden" name="mode" value="ai" />
                {fields("ai")}
                <TextAreaField
                  id="ai_instructions"
                  name="instructions"
                  label="Notlar ve yazıda kullanılacak bilgiler"
                  rows={5}
                  placeholder="Müşteriye özgü bilgileri buraya yazın: hizmet bölgesi, fiyat aralığı, öne çıkan özellikler, istenen uzunluk ve ton…"
                />
                <p className="text-xs text-slate-500">
                  Yazı, burada verdiğiniz bilgiyle yazılır; verilmeyen müşteri bilgisi uydurulmaz, yerine [BİLGİ GEREKİYOR] notu konur. Müşterinin adı,
                  sektörü ve yazdıklarınız yapay zekâ hizmetine (Anthropic) gönderilir. Her üretim ücretlidir; bir yazı bir dakikayı bulabilir.
                </p>
                <div>
                  <SubmitButton>Taslak üret</SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Yapay zekâ anahtarı tanımlı değil. Sunucuda ANTHROPIC_API_KEY tanımlanınca bu bölüm açılır.
              </p>
            )}
          </Card>
        ) : null}

        <Card title={`Taslaklar (${drafts.length})`}>
          {drafts.length === 0 ? <Empty>Henüz taslak yok.</Empty> : null}
          <ul className="divide-y divide-slate-200">
            {drafts.map((draft) => (
              <li key={draft.id} className="py-3">
                <details>
                  <summary className="cursor-pointer text-sm">
                    <span className="font-medium text-slate-900">{draft.topic}</span> <Badge>{kindLabel(draft.kind)}</Badge>{" "}
                    {draft.model ? <Badge className="bg-violet-100 text-violet-800">Yapay zekâ</Badge> : null}
                    <span className="block text-xs text-slate-500">
                      {formatDateTime(draft.created_at)} · {draft.creator?.full_name || draft.creator?.email || "—"}
                      {draft.keyword ? ` · ${draft.keyword}` : ""}
                      {draft.model ? ` · ${draft.model}, ${draft.input_tokens ?? 0} + ${draft.output_tokens ?? 0} token` : ""}
                    </span>
                  </summary>
                  <ActionForm action={updateDraft} className="mt-3 flex flex-col gap-2">
                    <input type="hidden" name="id" value={draft.id} />
                    <input type="hidden" name="client_id" value={id} />
                    <Field id={`topic_${draft.id}`} name="topic" label="Konu" defaultValue={draft.topic} required />
                    <TextAreaField id={`body_${draft.id}`} name="body" label="Metin" rows={18} defaultValue={draft.body} className="rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900" />
                    <div>
                      <SubmitButton variant="secondary">Kaydet</SubmitButton>
                    </div>
                  </ActionForm>
                  <ActionForm action={updateDraft} className="mt-1">
                    <input type="hidden" name="id" value={draft.id} />
                    <input type="hidden" name="client_id" value={id} />
                    <input type="hidden" name="intent" value="archive" />
                    <SubmitButton variant="ghost" size="sm">
                      Taslağı kaldır
                    </SubmitButton>
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
          <details className="mt-3 border-t border-slate-200 pt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-900">Elle taslak ekle</summary>
            <ActionForm action={createDraft} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="client_id" value={id} />
              {fields("manual")}
              <TextAreaField id="manual_body" name="body" label="Metin" rows={10} required />
              <div>
                <SubmitButton variant="secondary">Taslağı kaydet</SubmitButton>
              </div>
            </ActionForm>
          </details>
        </Card>
      </div>
    </>
  );
}
