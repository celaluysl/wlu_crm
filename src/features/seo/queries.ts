import "server-only";
import { createClient } from "@/lib/supabase/server";

export const BACKLINK_STATUS: Record<string, { label: string; className: string }> = {
  planned: { label: "Planlandı", className: "bg-slate-200 text-slate-700" },
  live: { label: "Yayında", className: "bg-emerald-100 text-emerald-800" },
  lost: { label: "Kayboldu", className: "bg-rose-100 text-rose-800" },
};

// Hizmetin anahtar kelimeleri, son ölçümleriyle. Sıra boşsa kelime ilk 100'de değildir.
export async function listKeywords(serviceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seo_keywords")
    .select("id, keyword, target_url, search_volume, seo_rankings(checked_on, position, url)")
    .eq("client_service_id", serviceId)
    .is("archived_at", null)
    .order("keyword")
    .order("checked_on", { referencedTable: "seo_rankings", ascending: false })
    .limit(12, { referencedTable: "seo_rankings" });
  if (error) throw new Error(error.message);
  return data.map((row) => {
    const history = row.seo_rankings;
    const [latest, previous] = history;
    const ranked = history.map((h) => h.position).filter((p): p is number => p !== null);
    return {
      id: row.id,
      keyword: row.keyword,
      targetUrl: row.target_url,
      volume: row.search_volume,
      measured: history.length > 0,
      position: latest?.position ?? null,
      checkedOn: latest?.checked_on ?? null,
      rankingUrl: latest?.url ?? null,
      // Artı değer yükseliş demektir (sıra numarası küçüldü). Karşılaştırılacak ölçüm yoksa null.
      change:
        latest && previous
          ? latest.position !== null && previous.position !== null
            ? previous.position - latest.position
            : latest.position !== null
              ? 101 - latest.position
              : previous.position !== null
                ? previous.position - 101
                : 0
          : null,
      best: ranked.length > 0 ? Math.min(...ranked) : null,
      // Eskiden yeniye son ölçümler.
      history: [...history].reverse().map((h) => ({ date: h.checked_on, position: h.position })),
    };
  });
}

export async function listBacklinks(serviceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seo_backlinks")
    .select("id, source_url, target_url, anchor, status, placed_on, notes")
    .eq("client_service_id", serviceId)
    .is("archived_at", null)
    .order("placed_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}
