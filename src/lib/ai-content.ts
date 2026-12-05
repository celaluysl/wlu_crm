import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// Yapay zekâ ile içerik taslağı. ANTHROPIC_API_KEY tanımlı değilse kapalıdır; her üretim ücretlidir.
export const CONTENT_MODEL = "claude-opus-5-5";

export const CONTENT_KINDS = [
  { value: "blog", label: "Blog / rehber yazısı" },
  { value: "service", label: "Hizmet sayfası" },
  { value: "category", label: "Kategori metni" },
  { value: "meta", label: "Başlık ve meta açıklaması" },
  { value: "social", label: "Sosyal medya gönderisi" },
  { value: "other", label: "Diğer" },
];

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const SYSTEM = `Bir dijital ajansın içerik yazarısın. Ajansın müşterileri için Türkçe, yayına aday içerik taslakları yazıyorsun; taslağı ajanstaki bir editör okuyup düzeltecek.

Taslak, müşterinin sitesinde ya da hesabında müşterinin adıyla yayınlanacağı için içindeki her olgu müşteriyi bağlar. Bu yüzden yalnızca sana verilen bilgiyi ve genel geçer, doğrulanabilir bilgiyi kullan. Müşteriye özgü olup sana verilmemiş her şeyi (fiyat, adres, telefon, kuruluş yılı, belge, referans, rakam, kampanya) uydurmak yerine yerine [BİLGİ GEREKİYOR: neyin gerektiği] yaz; editör orayı doldurur.

Okuyucu arama motorundan ya da sosyal medyadan gelen sıradan bir kişidir. Düz, açık bir Türkçeyle yaz; soruyu ilk paragrafta yanıtla, abartılı reklam dilinden ve boş girişlerden kaçın. Hedef ifade verilmişse başlıkta ve ilk paragrafta doğal biçimde geçsin; ifadeyi tekrar tekrar sıkıştırma.

Çıktı yalnızca taslağın kendisi olsun, Markdown biçiminde. Türe göre:
- Blog / rehber, hizmet sayfası, kategori metni: en başta "Title:" ve "Meta açıklaması:" satırları (title en çok 60, açıklama en çok 155 karakter), sonra tek bir H1 ve H2/H3 başlıklarıyla metin.
- Başlık ve meta açıklaması: üç ayrı seçenek.
- Sosyal medya gönderisi: üç ayrı seçenek, her biri kendi içinde tamam.`;

export type GeneratedContent = { body: string; inputTokens: number; outputTokens: number; model: string };

export async function generateContent(input: {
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

  const client = new Anthropic();
  try {
    // Uzun çıktı zaman aşımına düşmesin diye akışla istenir. Model güvenlik gerekçesiyle geri çevirirse
    // istek sunucuda yedek modele geçer.
    const message = await client.beta.messages
      .stream({
        model: CONTENT_MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: SYSTEM,
        messages: [{ role: "user", content: brief }],
      })
      .finalMessage();
    if (message.stop_reason === "refusal") return { error: "Model bu isteği yanıtlamadı. Konuyu ya da notları değiştirip yeniden deneyin." };
    const body = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (!body) return { error: "Model boş yanıt verdi. Yeniden deneyin." };
    return {
      body: message.stop_reason === "max_tokens" ? `${body}\n\n[Taslak uzunluk sınırında kesildi.]` : body,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      model: message.model,
    };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { error: "Yapay zekâ anahtarı geçersiz (ANTHROPIC_API_KEY)." };
    if (error instanceof Anthropic.RateLimitError) return { error: "Yapay zekâ hizmeti şu an yoğun. Birkaç dakika sonra yeniden deneyin." };
    if (error instanceof Anthropic.APIError) return { error: `Yapay zekâ hizmeti hata verdi (${error.status ?? "bağlantı"}).` };
    throw error;
  }
}
