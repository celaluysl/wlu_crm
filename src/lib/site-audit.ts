import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// Site denetimi: verilen adresten başlayıp aynı sitedeki birkaç sayfayı okur ve teknik eksikleri listeler.
// Sunucu dışarıya istek attığı için yalnızca herkese açık adreslere gidilir: iç ağ, yerel makine ve bulut
// yönetim adresleri reddedilir; yönlendirmeler tek tek denetlenir.

const MAX_PAGES = 15;
const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8_000;
const TOTAL_MS = 45_000;
const AGENT = "WelistupDenetim/1.0";

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96], ["2001:db8::", 32]] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

function isPublicAddress(address: string, family: number) {
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return !blocked.check(mapped[1], "ipv4");
    if (/^::ffff:/i.test(address)) return false;
    return !blocked.check(address, "ipv6");
  }
  return !blocked.check(address, "ipv4");
}

export class AuditError extends Error {}

// Adresi doğrular: yalnızca http/https, olağan kapı, herkese açık IP.
async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new AuditError("Yalnızca http ve https adresleri denetlenir.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new AuditError("Olağan dışı kapı numarası olan adres denetlenmez.");
  if (url.username || url.password) throw new AuditError("Kullanıcı adı içeren adres denetlenmez.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const family = isIP(host);
  const addresses = family ? [{ address: host, family }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new AuditError(`“${host}” adresi bulunamadı.`);
  if (!addresses.every((a) => isPublicAddress(a.address, a.family))) throw new AuditError("Bu adres iç ağa işaret ediyor; denetlenmez.");
}

type Fetched = { url: string; status: number; ms: number; html: string | null; redirected: boolean };

// Yönlendirmeleri elle izler ki her adım yeniden doğrulansın.
async function safeFetch(start: string): Promise<Fetched> {
  let current = new URL(start);
  const began = Date.now();
  for (let hop = 0; hop < 6; hop += 1) {
    await assertPublic(current);
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": AGENT, accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      current = new URL(location, current);
      continue;
    }
    const type = response.headers.get("content-type") ?? "";
    let html: string | null = null;
    if (/html|text\/plain|xml/i.test(type) && response.body) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (size < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
      }
      await reader.cancel().catch(() => {});
      html = new TextDecoder("utf-8").decode(Buffer.concat(chunks));
    } else {
      await response.body?.cancel();
    }
    return { url: current.toString(), status: response.status, ms: Date.now() - began, html, redirected: hop > 0 };
  }
  throw new AuditError("Çok fazla yönlendirme var.");
}

export type AuditSeverity = "high" | "medium" | "low";
export type AuditIssue = { code: string; severity: AuditSeverity; title: string; pages: string[] };
export type AuditPage = { url: string; status: number; ms: number; title: string | null; issues: string[] };
export type AuditResult = { url: string; score: number; pages: AuditPage[]; issues: AuditIssue[] };

const RULES: Record<string, { severity: AuditSeverity; title: string }> = {
  http_error: { severity: "high", title: "Sayfa hata veriyor (4xx / 5xx)" },
  no_https: { severity: "high", title: "Site https kullanmıyor" },
  noindex: { severity: "high", title: "Sayfa arama motorlarına kapalı (noindex)" },
  title_missing: { severity: "high", title: "Başlık etiketi (title) yok" },
  h1_missing: { severity: "medium", title: "H1 başlığı yok" },
  description_missing: { severity: "medium", title: "Meta açıklaması yok" },
  title_duplicate: { severity: "medium", title: "Aynı başlık birden çok sayfada kullanılmış" },
  canonical_missing: { severity: "medium", title: "Canonical etiketi yok" },
  mixed_content: { severity: "medium", title: "Güvenli sayfada http ile yüklenen içerik var" },
  robots_missing: { severity: "medium", title: "robots.txt yok" },
  sitemap_missing: { severity: "medium", title: "Site haritası (sitemap) bulunamadı" },
  slow: { severity: "medium", title: "Sayfa geç yanıt veriyor (2 saniyeden uzun)" },
  h1_multiple: { severity: "low", title: "Birden çok H1 başlığı var" },
  title_long: { severity: "low", title: "Başlık 60 karakterden uzun" },
  title_short: { severity: "low", title: "Başlık 10 karakterden kısa" },
  description_long: { severity: "low", title: "Meta açıklaması 160 karakterden uzun" },
  img_alt_missing: { severity: "low", title: "Alt metni olmayan görsel var" },
  viewport_missing: { severity: "low", title: "Mobil görünüm etiketi (viewport) yok" },
  lang_missing: { severity: "low", title: "Sayfa dili (html lang) belirtilmemiş" },
};
const WEIGHT: Record<AuditSeverity, number> = { high: 12, medium: 5, low: 2 };

function decode(text: string) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function attr(tag: string, name: string) {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return match ? decode(match[1] ?? match[2] ?? match[3] ?? "") : null;
}
function tags(html: string, name: string) {
  return html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
}

function inspect(page: Fetched): { title: string | null; issues: string[]; links: string[] } {
  const issues: string[] = [];
  if (page.status >= 400) issues.push("http_error");
  if (page.url.startsWith("http://")) issues.push("no_https");
  if (page.ms > 2000) issues.push("slow");
  if (!page.html || page.status >= 400) return { title: null, issues, links: [] };
  // Betik, stil ve yorumlar denetimi yanıltmasın.
  const html = page.html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, "");
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decode(titleMatch[1]) : "";
  if (!title) issues.push("title_missing");
  else if (title.length > 60) issues.push("title_long");
  else if (title.length < 10) issues.push("title_short");

  const metas = tags(html, "meta");
  const meta = (name: string) => metas.find((m) => (attr(m, "name") ?? attr(m, "property") ?? "").toLowerCase() === name);
  const description = meta("description");
  const descriptionText = description ? (attr(description, "content") ?? "") : "";
  if (!descriptionText) issues.push("description_missing");
  else if (descriptionText.length > 160) issues.push("description_long");
  const robots = meta("robots");
  if (robots && /noindex/i.test(attr(robots, "content") ?? "")) issues.push("noindex");
  if (!meta("viewport")) issues.push("viewport_missing");

  const h1 = tags(html, "h1").length;
  if (h1 === 0) issues.push("h1_missing");
  else if (h1 > 1) issues.push("h1_multiple");
  if (!tags(html, "link").some((l) => (attr(l, "rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"))) issues.push("canonical_missing");
  const htmlTag = tags(html, "html")[0];
  if (!htmlTag || !attr(htmlTag, "lang")) issues.push("lang_missing");
  const images = tags(html, "img");
  if (images.some((img) => attr(img, "alt") === null)) issues.push("img_alt_missing");
  if (page.url.startsWith("https://") && [...images, ...tags(page.html, "script"), ...tags(html, "iframe")].some((t) => /^http:\/\//i.test(attr(t, "src") ?? ""))) {
    issues.push("mixed_content");
  }

  const links: string[] = [];
  for (const anchor of tags(html, "a")) {
    const target = attr(anchor, "href");
    if (!target || /^(#|mailto:|tel:|javascript:)/i.test(target)) continue;
    try {
      const url = new URL(target, page.url);
      url.hash = "";
      if (/\.(pdf|jpe?g|png|gif|webp|svg|zip|rar|docx?|xlsx?|mp4|mp3)$/i.test(url.pathname)) continue;
      links.push(url.toString());
    } catch {
      // Bozuk bağlantı atlanır.
    }
  }
  return { title: title || null, issues, links };
}

export function normalizeAuditUrl(input: string) {
  const text = input.trim();
  if (!text) return null;
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
}

export async function auditSite(start: URL): Promise<AuditResult> {
  const deadline = Date.now() + TOTAL_MS;
  const first = await safeFetch(start.toString()).catch((error: unknown) => {
    if (error instanceof AuditError) throw error;
    throw new AuditError("Siteye ulaşılamadı. Adresi denetleyin.");
  });
  const origin = new URL(first.url).origin;
  const host = new URL(first.url).hostname.replace(/^www\./, "");
  const sameSite = (url: string) => new URL(url).hostname.replace(/^www\./, "") === host;

  const pages: AuditPage[] = [];
  const seen = new Set<string>([first.url.replace(/\/$/, "")]);
  const queue: string[] = [];
  const take = (page: Fetched) => {
    const result = inspect(page);
    pages.push({ url: page.url, status: page.status, ms: page.ms, title: result.title, issues: result.issues });
    for (const link of result.links) {
      const key = link.replace(/\/$/, "");
      if (!seen.has(key) && sameSite(link) && seen.size < MAX_PAGES * 4) {
        seen.add(key);
        queue.push(link);
      }
    }
  };
  take(first);

  while (queue.length > 0 && pages.length < MAX_PAGES && Date.now() < deadline) {
    const batch = queue.splice(0, Math.min(4, MAX_PAGES - pages.length));
    const fetched = await Promise.all(batch.map((url) => safeFetch(url).catch(() => null)));
    for (const page of fetched) {
      // Başka siteye yönlenen bağlantı denetime girmez.
      if (page && sameSite(page.url) && (page.html !== null || page.status >= 400)) take(page);
    }
  }

  // Site geneli: robots.txt ve site haritası.
  const siteIssues: string[] = [];
  const robots = await safeFetch(`${origin}/robots.txt`).catch(() => null);
  const robotsOk = Boolean(robots && robots.status === 200 && robots.html && !/<html/i.test(robots.html));
  if (!robotsOk) siteIssues.push("robots_missing");
  const declared = robotsOk ? /^\s*sitemap:\s*(\S+)/im.exec(robots?.html ?? "")?.[1] : null;
  const sitemap = await safeFetch(declared ?? `${origin}/sitemap.xml`).catch(() => null);
  if (!sitemap || sitemap.status !== 200 || !/<(urlset|sitemapindex)\b/i.test(sitemap.html ?? "")) siteIssues.push("sitemap_missing");

  // Aynı başlığı taşıyan sayfalar.
  const byTitle = new Map<string, AuditPage[]>();
  for (const page of pages) {
    if (page.title) byTitle.set(page.title, [...(byTitle.get(page.title) ?? []), page]);
  }
  for (const group of byTitle.values()) {
    if (group.length > 1) for (const page of group) page.issues.push("title_duplicate");
  }

  const issueMap = new Map<string, string[]>();
  for (const page of pages) for (const code of page.issues) issueMap.set(code, [...(issueMap.get(code) ?? []), page.url]);
  for (const code of siteIssues) issueMap.set(code, [origin]);
  const order: AuditSeverity[] = ["high", "medium", "low"];
  const issues = [...issueMap.entries()]
    .map(([code, urls]) => ({ code, severity: RULES[code].severity, title: RULES[code].title, pages: urls }))
    .sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || b.pages.length - a.pages.length);
  // Puan: her sorun türü ağırlığı kadar, etkilediği sayfa oranına göre düşer.
  const penalty = issues.reduce((sum, issue) => sum + WEIGHT[issue.severity] * Math.min(1, 0.5 + issue.pages.length / (2 * pages.length)), 0);
  return { url: first.url, score: Math.max(0, Math.round(100 - penalty)), pages, issues };
}
