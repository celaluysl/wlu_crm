import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Card, Empty } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { SummaryStrip } from "@/components/ui/summary";
import { TextAreaField } from "@/components/ui/textarea-field";
import { getClientService } from "@/features/clients/queries";
import { addBacklink, addKeywords, pasteRankings, saveRankings, updateBacklink, updateKeyword } from "@/features/seo/actions";
import { BACKLINK_STATUS, listBacklinks, listKeywords } from "@/features/seo/queries";
import { requireUser } from "@/lib/auth/current-user";
import { formatDate, today } from "@/lib/format";
import { isUuid } from "@/lib/forms";

export const metadata: Metadata = { title: "SEO takibi" };

function href(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default async function SeoPage({ params }: { params: Promise<{ id: string; serviceId: string }> }) {
  await requireUser();
  const { id: clientId, serviceId } = await params;
  if (!isUuid(clientId) || !isUuid(serviceId)) notFound();
  const [detail, keywords, backlinks] = await Promise.all([getClientService(serviceId), listKeywords(serviceId), listBacklinks(serviceId)]);
  if (!detail || detail.service.client_id !== clientId) notFound();
  const title = detail.service.name || detail.service.services?.name || "Hizmet";
  const day = today();
  const ranked = keywords.filter((k) => k.position !== null);
  const average = ranked.length > 0 ? ranked.reduce((sum, k) => sum + (k.position as number), 0) / ranked.length : null;
  const lastCheck = keywords.map((k) => k.checkedOn).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
  const ids = (
    <>
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="client_service_id" value={serviceId} />
    </>
  );
  const input = "h-8 rounded border border-slate-300 px-2 text-xs";

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href={`/musteriler/${clientId}/hizmetler/${serviceId}`} className="text-slate-600 underline-offset-4 hover:underline">
          ← {detail.service.clients?.name ?? "Müşteri"} · {title}
        </Link>
      </p>
      <PageHeader
        title="SEO takibi"
        description="Anahtar kelimeler, sıra geçmişi ve backlink kaydı. Sıralar elle girilir ya da başka bir araçtan kopyalanıp yapıştırılır."
      />
      <SummaryStrip
        items={[
          { label: "Anahtar kelime", value: String(keywords.length) },
          { label: "İlk 3’te", value: String(ranked.filter((k) => (k.position as number) <= 3).length), tone: "good" },
          { label: "İlk 10’da", value: String(ranked.filter((k) => (k.position as number) <= 10).length) },
          {
            label: lastCheck ? `Ortalama sıra · son ölçüm ${formatDate(lastCheck)}` : "Ortalama sıra",
            value: average === null ? "—" : average.toFixed(1).replace(".", ","),
          },
        ]}
      />

      <div className="flex flex-col gap-6">
        <Card title={`Anahtar kelimeler (${keywords.length})`}>
          {keywords.length === 0 ? (
            <Empty>Henüz kelime yok. Aşağıdan ekleyin.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Kelime</th>
                    <th className="py-2 pr-3 text-right font-medium">Hacim</th>
                    <th className="py-2 pr-3 text-right font-medium">Sıra</th>
                    <th className="py-2 pr-3 text-right font-medium">Değişim</th>
                    <th className="py-2 pr-3 text-right font-medium">En iyi</th>
                    <th className="py-2 pr-3 font-medium">Son ölçümler (eskiden yeniye)</th>
                    <th className="py-2 font-medium">Son ölçüm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {keywords.map((k) => (
                    <tr key={k.id}>
                      <td className="py-2 pr-3 align-top">
                        <p className="font-medium text-slate-900">{k.keyword}</p>
                        {k.targetUrl ? (
                          <a href={href(k.targetUrl)} target="_blank" rel="noreferrer noopener" className="text-xs break-all text-slate-500 underline underline-offset-4">
                            {k.targetUrl}
                          </a>
                        ) : null}
                        <details className="text-xs">
                          <summary className="cursor-pointer text-slate-400 hover:text-slate-900">Düzelt</summary>
                          <ActionForm action={updateKeyword} className="mt-1 flex flex-wrap items-center gap-1.5">
                            {ids}
                            <input type="hidden" name="id" value={k.id} />
                            <input name="target_url" defaultValue={k.targetUrl ?? ""} placeholder="Hedef sayfa" aria-label="Hedef sayfa" className={`${input} w-48`} />
                            <input name="search_volume" inputMode="numeric" defaultValue={k.volume ?? ""} placeholder="Aylık arama" aria-label="Aylık arama hacmi" className={`${input} w-24`} />
                            <SubmitButton variant="secondary" size="sm">
                              Kaydet
                            </SubmitButton>
                          </ActionForm>
                          <ActionForm action={updateKeyword} className="mt-1">
                            {ids}
                            <input type="hidden" name="id" value={k.id} />
                            <input type="hidden" name="intent" value="archive" />
                            <SubmitButton variant="ghost" size="sm">
                              Listeden kaldır
                            </SubmitButton>
                          </ActionForm>
                        </details>
                      </td>
                      <td className="py-2 pr-3 text-right align-top tabular-nums text-slate-600">{k.volume ?? "—"}</td>
                      <td className="py-2 pr-3 text-right align-top text-base font-semibold tabular-nums text-slate-900">
                        {k.position ?? (k.measured ? "100+" : "—")}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right align-top tabular-nums ${k.change === null || k.change === 0 ? "text-slate-400" : k.change > 0 ? "text-emerald-700" : "text-rose-700"}`}
                      >
                        {k.change === null ? "—" : k.change === 0 ? "=" : k.change > 0 ? `▲ ${k.change}` : `▼ ${-k.change}`}
                      </td>
                      <td className="py-2 pr-3 text-right align-top tabular-nums text-slate-600">{k.best ?? "—"}</td>
                      <td className="py-2 pr-3 align-top text-xs tabular-nums text-slate-600">
                        {k.history.length === 0
                          ? "—"
                          : k.history.map((h, index) => (
                              <span key={h.date} title={formatDate(h.date)}>
                                {index > 0 ? " → " : ""}
                                {h.position ?? "100+"}
                              </span>
                            ))}
                      </td>
                      <td className="py-2 align-top text-xs text-slate-500">{k.checkedOn ? formatDate(k.checkedOn) : "ölçülmedi"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <details className="mt-3 border-t border-slate-200 pt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-900">Kelime ekle</summary>
            <ActionForm action={addKeywords} className="mt-3 flex flex-col gap-2">
              {ids}
              <TextAreaField id="keywords" label="Kelimeler (her satıra bir tane)" rows={5} placeholder={"depo kiralama\nambar kiralama istanbul;https://ornek.com/ambar"} required />
              <p className="text-xs text-slate-500">Hedef sayfa yazmak isterseniz kelimeden sonra noktalı virgül koyun. Listede olan kelimeler atlanır.</p>
              <div>
                <SubmitButton>Ekle</SubmitButton>
              </div>
            </ActionForm>
          </details>
        </Card>

        {keywords.length > 0 ? (
          <Card title="Sıra gir">
            <ActionForm action={saveRankings} className="flex flex-col gap-3">
              {ids}
              <div className="w-44">
                <Field id="checked_on" label="Ölçüm tarihi" type="date" defaultValue={day} required />
              </div>
              <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
                {keywords.map((k) => (
                  <label key={k.id} className="flex items-center justify-between gap-2 text-sm text-slate-800">
                    <span className="min-w-0 truncate">{k.keyword}</span>
                    <input name={`pos_${k.id}`} inputMode="numeric" placeholder={k.position ? String(k.position) : "—"} aria-label={`${k.keyword} sırası`} className={`${input} w-16 text-right`} />
                  </label>
                ))}
              </div>
              <p className="text-xs text-slate-500">1–100 arası sıra yazın; ilk 100’de değilse “-” yazın. Boş bıraktığınız kelime atlanır. Aynı güne ikinci kez yazarsanız önceki düzeltilir.</p>
              <div>
                <SubmitButton>Sıraları kaydet</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        ) : null}

        <Card title="Listeden yapıştır">
          <ActionForm action={pasteRankings} className="flex flex-col gap-2">
            {ids}
            <div className="w-44">
              <Field id="paste_checked_on" name="checked_on" label="Ölçüm tarihi" type="date" defaultValue={day} required />
            </div>
            <TextAreaField id="rows" label="Kelime ve sıra (her satıra bir tane)" rows={5} placeholder={"depo kiralama;7\nambar kiralama istanbul;-"} required />
            <p className="text-xs text-slate-500">
              Sıra takip aracından ya da Excel’den iki sütunu (kelime, sıra) kopyalayıp yapıştırabilirsiniz. Listede olmayan kelime kendiliğinden eklenir.
            </p>
            <div>
              <SubmitButton variant="secondary">Yapıştırılanı kaydet</SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card title={`Backlinkler (${backlinks.length})`}>
          {backlinks.length === 0 ? <Empty>Kayıtlı backlink yok.</Empty> : null}
          <ul className="divide-y divide-slate-200 text-sm">
            {backlinks.map((link) => {
              const status = BACKLINK_STATUS[link.status] ?? BACKLINK_STATUS.live;
              return (
                <li key={link.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <a href={href(link.source_url)} target="_blank" rel="noreferrer noopener nofollow" className="font-medium break-all text-slate-900 underline underline-offset-4">
                      {link.source_url}
                    </a>{" "}
                    <Badge className={status.className}>{status.label}</Badge>
                    <p className="text-xs break-all text-slate-500">
                      {[link.anchor ? `“${link.anchor}”` : null, link.target_url ? `→ ${link.target_url}` : null, link.placed_on ? formatDate(link.placed_on) : null, link.notes]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {(["live", "lost", "archive"] as const)
                      .filter((intent) => intent !== link.status)
                      .map((intent) => (
                        <ActionForm key={intent} action={updateBacklink}>
                          {ids}
                          <input type="hidden" name="id" value={link.id} />
                          <input type="hidden" name="intent" value={intent} />
                          <SubmitButton variant="ghost" size="sm">
                            {intent === "live" ? "Yayında" : intent === "lost" ? "Kayboldu" : "Kaldır"}
                          </SubmitButton>
                        </ActionForm>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <details className="mt-3 border-t border-slate-200 pt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-900">Backlink ekle</summary>
            <ActionForm action={addBacklink} className="mt-3 flex flex-col gap-3">
              {ids}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field id="source_url" label="Bağlantının bulunduğu sayfa" placeholder="https://" required />
                <Field id="target_url" label="Gittiği sayfa" placeholder="https://" />
                <Field id="anchor" label="Bağlantı metni" />
                <SelectField
                  id="status"
                  label="Durum"
                  options={Object.entries(BACKLINK_STATUS).map(([value, s]) => ({ value, label: s.label }))}
                  defaultValue="live"
                />
                <Field id="placed_on" label="Tarih" type="date" defaultValue={day} />
                <Field id="backlink_notes" name="notes" label="Not" />
              </div>
              <div>
                <SubmitButton>Ekle</SubmitButton>
              </div>
            </ActionForm>
          </details>
        </Card>
      </div>
    </>
  );
}
