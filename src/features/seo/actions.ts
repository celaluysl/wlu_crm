"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { dateOrNull, describeDbError, intOrNull, NO_PERMISSION, text, textOrNull, uuidOrNull } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

function ids(formData: FormData) {
  const clientId = uuidOrNull(formData, "client_id");
  const serviceId = uuidOrNull(formData, "client_service_id");
  return clientId && serviceId ? { clientId, serviceId, path: `/musteriler/${clientId}/hizmetler/${serviceId}` } : null;
}

// "7", "-" (ilk 100'de yok) ya da boş. Geçersizse undefined.
function parsePosition(value: string): number | null | undefined {
  const v = value.trim();
  if (v === "-" || v === "0" || /^(yok|100\+)$/i.test(v)) return null;
  if (!/^\d{1,3}$/.test(v)) return undefined;
  const n = Number(v);
  return n >= 1 && n <= 100 ? n : n > 100 ? null : undefined;
}

// Bir günün ölçümlerini yazar: o gün için kayıt varsa düzeltir, yoksa ekler.
async function writeRankings(supabase: Supabase, date: string, entries: { keywordId: string; position: number | null }[]) {
  if (entries.length === 0) return null;
  const { data: existing, error: readError } = await supabase
    .from("seo_rankings")
    .select("id, keyword_id")
    .eq("checked_on", date)
    .in("keyword_id", entries.map((e) => e.keywordId));
  if (readError) return readError;
  const known = new Map((existing ?? []).map((row) => [row.keyword_id, row.id]));
  const fresh = entries.filter((e) => !known.has(e.keywordId));
  if (fresh.length > 0) {
    const { error } = await supabase
      .from("seo_rankings")
      .insert(fresh.map((e) => ({ keyword_id: e.keywordId, checked_on: date, position: e.position })));
    if (error) return error;
  }
  const results = await Promise.all(
    entries
      .filter((e) => known.has(e.keywordId))
      .map((e) => supabase.from("seo_rankings").update({ position: e.position }).eq("id", known.get(e.keywordId) as string)),
  );
  return results.find((r) => r.error)?.error ?? null;
}

// Her satır bir kelime. İstenirse "kelime;hedef sayfa" biçiminde yazılır. Var olan kelimeler atlanır.
export async function addKeywords(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  if (!target) return { error: "Geçersiz istek." };
  const lines = text(formData, "keywords")
    .split(/\r?\n/)
    .map((line) => line.split(/[;\t]/).map((part) => part.trim()))
    .filter(([keyword]) => keyword);
  if (lines.length === 0) return { error: "En az bir kelime yazın." };
  if (lines.length > 200) return { error: "Bir seferde en çok 200 kelime eklenir." };
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("seo_keywords")
    .select("keyword")
    .eq("client_service_id", target.serviceId)
    .is("archived_at", null);
  if (readError) return { error: describeDbError(readError, "Kelimeler okunamadı.") };
  const seen = new Set((existing ?? []).map((k) => k.keyword.toLocaleLowerCase("tr")));
  const rows = [];
  for (const [keyword, url] of lines) {
    const key = keyword.toLocaleLowerCase("tr");
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ client_service_id: target.serviceId, keyword, target_url: url || null });
  }
  if (rows.length === 0) return { success: "Yazılan kelimelerin hepsi zaten listede." };
  const { error } = await supabase.from("seo_keywords").insert(rows);
  if (error) return { error: describeDbError(error, "Kelimeler eklenemedi.") };
  revalidatePath(target.path, "layout");
  return { success: `${rows.length} kelime eklendi.` };
}

export async function updateKeyword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  const id = uuidOrNull(formData, "id");
  if (!target || !id) return { error: "Geçersiz istek." };
  const values =
    formData.get("intent") === "archive"
      ? { archived_at: new Date().toISOString() }
      : { target_url: textOrNull(formData, "target_url"), search_volume: intOrNull(formData, "search_volume") };
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_keywords").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Kelime güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(target.path, "layout");
}

// Tablodaki kutulardan o günün sıralarını yazar. Boş bırakılan kelime atlanır; "-" ilk 100'de yok demektir.
export async function saveRankings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  const date = dateOrNull(formData, "checked_on");
  if (!target) return { error: "Geçersiz istek." };
  if (!date) return { error: "Ölçüm tarihi gerekli." };
  const entries: { keywordId: string; position: number | null }[] = [];
  for (const [name, value] of formData.entries()) {
    if (!name.startsWith("pos_") || typeof value !== "string" || !value.trim()) continue;
    const position = parsePosition(value);
    if (position === undefined) return { error: `Geçersiz sıra: “${value}”. 1–100 arası sayı ya da “-” yazın.` };
    entries.push({ keywordId: name.slice(4), position });
  }
  if (entries.length === 0) return { error: "Hiç sıra yazılmadı." };
  const supabase = await createClient();
  const error = await writeRankings(supabase, date, entries);
  if (error) return { error: describeDbError(error, "Sıralar kaydedilemedi.") };
  revalidatePath(target.path, "layout");
  return { success: `${entries.length} ölçüm kaydedildi.` };
}

// Başka bir araçtan kopyalanan liste: her satır "kelime;sıra" (ya da sekmeyle ayrılmış). Listede olmayan kelime eklenir.
export async function pasteRankings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  const date = dateOrNull(formData, "checked_on");
  if (!target) return { error: "Geçersiz istek." };
  if (!date) return { error: "Ölçüm tarihi gerekli." };
  const parsed: { keyword: string; position: number | null }[] = [];
  for (const line of text(formData, "rows").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split(/[;\t]/).map((part) => part.trim());
    const position = parsePosition(parts[1] ?? "");
    if (!parts[0] || position === undefined) return { error: `Okunamayan satır: “${line.trim().slice(0, 60)}”. Biçim: kelime;sıra` };
    parsed.push({ keyword: parts[0], position });
  }
  if (parsed.length === 0) return { error: "Yapıştırılan liste boş." };
  if (parsed.length > 500) return { error: "Bir seferde en çok 500 satır işlenir." };

  const supabase = await createClient();
  const read = () => supabase.from("seo_keywords").select("id, keyword").eq("client_service_id", target.serviceId).is("archived_at", null);
  let { data: keywords, error } = await read();
  if (error) return { error: describeDbError(error, "Kelimeler okunamadı.") };
  const key = (value: string) => value.toLocaleLowerCase("tr");
  const known = new Set((keywords ?? []).map((k) => key(k.keyword)));
  const missing = [...new Map(parsed.filter((p) => !known.has(key(p.keyword))).map((p) => [key(p.keyword), p.keyword])).values()];
  if (missing.length > 0) {
    const inserted = await supabase.from("seo_keywords").insert(missing.map((keyword) => ({ client_service_id: target.serviceId, keyword })));
    if (inserted.error) return { error: describeDbError(inserted.error, "Yeni kelimeler eklenemedi.") };
    ({ data: keywords, error } = await read());
    if (error) return { error: describeDbError(error, "Kelimeler okunamadı.") };
  }
  const idOf = new Map((keywords ?? []).map((k) => [key(k.keyword), k.id]));
  // Aynı kelime iki kez geçtiyse son satır geçerlidir.
  const entries = [...new Map(parsed.map((p) => [idOf.get(key(p.keyword)) as string, p.position])).entries()]
    .filter(([keywordId]) => keywordId)
    .map(([keywordId, position]) => ({ keywordId, position }));
  const writeError = await writeRankings(supabase, date, entries);
  if (writeError) return { error: describeDbError(writeError, "Sıralar kaydedilemedi.") };
  revalidatePath(target.path, "layout");
  return { success: `${entries.length} ölçüm kaydedildi${missing.length > 0 ? `, ${missing.length} yeni kelime eklendi` : ""}.` };
}

const BACKLINK_STATUSES = ["planned", "live", "lost"];

export async function addBacklink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  const source = text(formData, "source_url");
  if (!target) return { error: "Geçersiz istek." };
  if (!source) return { error: "Bağlantının bulunduğu sayfa gerekli." };
  const status = text(formData, "status");
  const supabase = await createClient();
  const { error } = await supabase.from("seo_backlinks").insert({
    client_service_id: target.serviceId,
    source_url: source,
    target_url: textOrNull(formData, "target_url"),
    anchor: textOrNull(formData, "anchor"),
    status: BACKLINK_STATUSES.includes(status) ? status : "live",
    placed_on: dateOrNull(formData, "placed_on"),
    notes: textOrNull(formData, "notes"),
  });
  if (error) return { error: describeDbError(error, "Backlink eklenemedi.") };
  revalidatePath(target.path, "layout");
}

export async function updateBacklink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const target = ids(formData);
  const id = uuidOrNull(formData, "id");
  const intent = text(formData, "intent");
  if (!target || !id) return { error: "Geçersiz istek." };
  const values = intent === "archive" ? { archived_at: new Date().toISOString() } : BACKLINK_STATUSES.includes(intent) ? { status: intent } : null;
  if (!values) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_backlinks").update(values).eq("id", id).select("id");
  if (error) return { error: describeDbError(error, "Backlink güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(target.path, "layout");
}
