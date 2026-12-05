import "server-only";
import { CONTENT_KINDS } from "@/lib/content-kinds";
import { getIntegrationSecret } from "@/lib/integrations";
import { createClient } from "@/lib/supabase/server";

// Yapay zekâ ile içerik taslağı. OpenRouter (openrouter.ai) üzerinden çalışır: tek anahtarla birçok sağlayıcının
// modeli kullanılır. Anahtar Ayarlar > Bağlantılar, model Ayarlar > Yapay zekâ sayfasından girilir.
// Anahtar girilmemişse kapalıdır; her üretim ücretlidir.
const API = "https://openrouter.ai/api/v1";
export const DEFAULT_AI_MODEL = "anthropic/claude-sonnet-5.5";
const MODEL_ID = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;

export function isModelId(value: string) {
  return value.length <= 120 && MODEL_ID.test(value);
}

export async function getContentModel() {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "ai_model").maybeSingle();
  return typeof data?.value === "string" && isModelId(data.value) ? data.value : DEFAULT_AI_MODEL;
}

export async function aiEnabled() {
  return Boolean(await getIntegrationSecret("openrouter_api_key"));
}

export type AiModel = { id: string; name: string; inputPrice: number; outputPrice: number };

// OpenRouter'ın o an sunduğu, metin üreten modeller. Fiyat milyon token başına dolardır. Liste alınamazsa null döner.
export async function listAiModels(): Promise<AiModel[] | null> {
  try {
    const response = await fetch(`${API}/models`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      data?: { id?: string; name?: string; pricing?: { prompt?: string; completion?: string }; architecture?: { output_modalities?: string[] } }[];
    };
    return (json.data ?? [])
      .filter((m) => typeof m.id === "string" && isModelId(m.id) && (m.architecture?.output_modalities ?? ["text"]).includes("text"))
      .map((m) => ({
        id: m.id as string,
        name: m.name || (m.id as string),
        inputPrice: Number(m.pricing?.prompt ?? 0) * 1_000_000,
        outputPrice: Number(m.pricing?.completion ?? 0) * 1_000_000,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  } catch {
    return null;
  }
}

// Kayıtlı anahtarı dener: ücretsiz bir "anahtar bilgisi" isteği.
export async function testAiKey(): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = await getIntegrationSecret("openrouter_api_key");
  if (!apiKey) return { ok: false, error: "Önce anahtarı kaydedin." };
  try {
    const response = await fetch(`${API}/key`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (response.ok) return { ok: true };
    if (response.status === 401) return { ok: false, error: "OpenRouter bu anahtarı kabul etmedi." };
    return { ok: false, error: `OpenRouter hata verdi (${response.status}).` };
  } catch {
    return { ok: false, error: "OpenRouter'a ulaşılamadı." };
  }
}

const SYSTEM = `Bir dijital ajansın içerik yazarısın. Ajansın müşterileri için Türkçe, yayına aday içerik taslakları yazıyorsun; taslağı ajanstaki bir editör okuyup düzeltecek.

Taslak, müşterinin sitesinde ya da hesabında müşterinin adıyla yayınlanacağı için içindeki her olgu müşteriyi bağlar. Bu yüzden yalnızca sana verilen bilgiyi ve genel geçer, doğrulanabilir bilgiyi kullan. Müşteriye özgü olup sana verilmemiş her şeyi (fiyat, adres, telefon, kuruluş yılı, belge, referans, rakam, kampanya) uydurmak yerine yerine [BİLGİ GEREKİYOR: neyin gerektiği] yaz; editör orayı doldurur.

Okuyucu arama motorundan ya da sosyal medyadan gelen sıradan bir kişidir. Düz, açık bir Türkçeyle yaz; soruyu ilk paragrafta yanıtla, abartılı reklam dilinden ve boş girişlerden kaçın. Hedef ifade verilmişse başlıkta ve ilk paragrafta doğal biçimde geçsin; ifadeyi tekrar tekrar sıkıştırma.

Çıktı yalnızca taslağın kendisi olsun, Markdown biçiminde. Türe göre:
- Blog / rehber, hizmet sayfası, kategori metni: en başta "Title:" ve "Meta açıklaması:" satırları (title en çok 60, açıklama en çok 155 karakter), sonra tek bir H1 ve H2/H3 başlıklarıyla metin.
- Başlık ve meta açıklaması: üç ayrı seçenek.
- Sosyal medya gönderisi: üç ayrı seçenek, her biri kendi içinde tamam.`;

export type GeneratedContent = { body: string; inputTokens: number; outputTokens: number; model: string };

function describeStatus(status: number) {
  if (status === 401) return "Yapay zekâ anahtarı geçersiz. Ayarlar > Bağlantılar sayfasından yenileyin.";
  if (status === 402) return "OpenRouter hesabında yeterli bakiye yok. Bakiye yükleyip yeniden deneyin.";
  if (status === 403) return "Seçili model bu istek için kullanılamıyor. Ayarlar > Yapay zekâ sayfasından başka bir model seçin.";
  if (status === 400 || status === 404) return "Seçili yapay zekâ modeli bulunamadı ya da isteği kabul etmedi. Ayarlar > Yapay zekâ sayfasından başka bir model seçin.";
  if (status === 429) return "Yapay zekâ hizmeti şu an yoğun. Birkaç dakika sonra yeniden deneyin.";
  return `Yapay zekâ hizmeti hata verdi (${status}).`;
}

export async function generateContent(input: {
  model: string;
  client: string;
  sector: string | null;
  service: string | null;
  kind: string;
  topic: string;
  keyword: string | null;
  instructions: string | null;
}): Promise<GeneratedContent | { error: string }> {
  const kind = CONTENT_KINDS.find((k) => k.value === input.kind)?.label ?? "İçerik";
  const brief = [
    `Müşteri: ${input.client}`,
    input.sector ? `Sektör: ${input.sector}` : null,
    input.service ? `Verdiğimiz hizmet: ${input.service}` : null,
    `İçerik türü: ${kind}`,
    `Konu: ${input.topic}`,
    input.keyword ? `Hedef ifade: ${input.keyword}` : null,
    input.instructions ? `Editörün notları ve verdiği bilgiler:\n${input.instructions}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const apiKey = await getIntegrationSecret("openrouter_api_key");
  if (!apiKey) return { error: "Yapay zekâ anahtarı girilmemiş. Ayarlar > Bağlantılar sayfasından girin." };

  let response: Response;
  try {
    response = await fetch(`${API}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "Welistup CRM" },
      body: JSON.stringify({
        model: input.model,
        max_tokens: 16000,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: brief },
        ],
      }),
      signal: AbortSignal.timeout(270_000),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return { error: "Model zamanında yanıt vermedi. Yeniden deneyin ya da daha hızlı bir model seçin." };
    return { error: "Yapay zekâ hizmetine ulaşılamadı." };
  }
  if (!response.ok) return { error: describeStatus(response.status) };

  // OpenRouter, sağlayıcı hatasını 200 yanıtının içinde de bildirebilir.
  const json = (await response.json().catch(() => null)) as {
    error?: { code?: number | string };
    model?: string;
    choices?: { finish_reason?: string | null; message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  } | null;
  if (!json) return { error: "Yapay zekâ hizmetinden anlaşılır bir yanıt gelmedi. Yeniden deneyin." };
  if (json.error) return { error: describeStatus(Number(json.error.code) || 500) };
  const choice = json.choices?.[0];
  if (choice?.finish_reason === "content_filter") return { error: "Model bu isteği yanıtlamadı. Konuyu ya da notları değiştirip yeniden deneyin." };
  const body = (choice?.message?.content ?? "").trim();
  if (!body) return { error: "Model boş yanıt verdi. Yeniden deneyin ya da başka bir model seçin." };
  return {
    body: choice?.finish_reason === "length" ? `${body}\n\n[Taslak uzunluk sınırında kesildi.]` : body,
    inputTokens: json.usage?.prompt_tokens ?? 0,
    outputTokens: json.usage?.completion_tokens ?? 0,
    model: json.model || input.model,
  };
}
