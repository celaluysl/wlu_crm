import "server-only";
import { cache } from "react";
import { encryptIntegrationSecret, getIntegrationSecret } from "@/lib/integrations";
import { createClient } from "@/lib/supabase/server";

// Google bağlantısı: ajansın Google hesabı bir kez bağlanır (OAuth), o hesabın eriştiği Search Console siteleri ve
// Analytics mülkleri okunur. Yalnızca okuma izni istenir. Yenileme anahtarı veritabanında şifreli durur;
// erişim anahtarı her istekte ondan üretilir ve hiçbir yere yazılmaz.
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
];
const REQUIRED_SCOPES = SCOPES.slice(0, 2);

export const GOOGLE_CALLBACK_PATH = "/ayarlar/baglantilar/google/donus";
export const GOOGLE_STATE_COOKIE = "google_oauth_state";

export async function googleClientReady() {
  const [id, secret] = await Promise.all([getIntegrationSecret("google_client_id"), getIntegrationSecret("google_client_secret")]);
  return Boolean(id && secret);
}

// Kullanıcının Google'da izin vereceği adres.
export async function googleAuthUrl(origin: string, state: string) {
  const clientId = await getIntegrationSecret("google_client_id");
  if (!clientId) return null;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}${GOOGLE_CALLBACK_PATH}`,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Her bağlanışta yenileme anahtarı gelsin diye izin ekranı yeniden gösterilir.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = { access_token?: string; refresh_token?: string; scope?: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse | null> {
  const [clientId, clientSecret] = await Promise.all([getIntegrationSecret("google_client_id"), getIntegrationSecret("google_client_secret")]);
  if (!clientId || !clientSecret) return null;
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...body, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as TokenResponse;
  } catch {
    return null;
  }
}

async function googleGet<T>(url: string, accessToken: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

// Google'dan dönen kodu yenileme anahtarına çevirir ve saklar. Hata olursa nedenini kısa bir kodla döner.
export async function connectGoogleAccount(code: string, origin: string): Promise<"ok" | "token" | "scope" | "save"> {
  const token = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: `${origin}${GOOGLE_CALLBACK_PATH}` });
  if (!token?.access_token || !token.refresh_token) return "token";
  // Kullanıcı izin ekranında kutulardan birini işaretlemediyse bağlantı işe yaramaz.
  const granted = (token.scope ?? "").split(" ");
  if (!REQUIRED_SCOPES.every((scope) => granted.includes(scope))) return "scope";
  const info = await googleGet<{ email?: string }>("https://www.googleapis.com/oauth2/v3/userinfo", token.access_token);

  const supabase = await createClient();
  const saved = await supabase
    .from("integration_secrets")
    .update({ secret_cipher: encryptIntegrationSecret("google_refresh_token", token.refresh_token), hint: token.refresh_token.slice(-4) })
    .eq("key", "google_refresh_token")
    .select("id");
  if (saved.error || saved.data.length === 0) return "save";
  await supabase.from("app_settings").update({ value: info?.email ?? "" }).eq("key", "google_account");
  return "ok";
}

export async function disconnectGoogleAccount() {
  const refreshToken = await getIntegrationSecret("google_refresh_token");
  if (refreshToken) {
    // Google'daki izni de geri alır; ulaşılamazsa yine de buradaki anahtar silinir.
    await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    }).catch(() => null);
  }
  const supabase = await createClient();
  const cleared = await supabase.from("integration_secrets").update({ secret_cipher: null, hint: null }).eq("key", "google_refresh_token").select("id");
  if (cleared.error || cleared.data.length === 0) return false;
  await supabase.from("app_settings").update({ value: "" }).eq("key", "google_account");
  return true;
}

// Kısa ömürlü erişim anahtarı. Bağlantı yoksa ya da Google yenileme anahtarını artık kabul etmiyorsa null.
export const getGoogleAccessToken = cache(async (): Promise<string | null> => {
  const refreshToken = await getIntegrationSecret("google_refresh_token");
  if (!refreshToken) return null;
  const token = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
  return token?.access_token ?? null;
});

export type SearchConsoleSite = { siteUrl: string; permission: string };

// Bağlı hesabın Search Console'da eriştiği siteler. Alınamazsa null.
export async function listSearchConsoleSites(): Promise<SearchConsoleSite[] | null> {
  const accessToken = await getGoogleAccessToken();
  if (!accessToken) return null;
  const json = await googleGet<{ siteEntry?: { siteUrl?: string; permissionLevel?: string }[] }>("https://www.googleapis.com/webmasters/v3/sites", accessToken);
  if (!json) return null;
  return (json.siteEntry ?? [])
    .filter((s) => typeof s.siteUrl === "string" && s.permissionLevel !== "siteUnverifiedUser")
    .map((s) => ({ siteUrl: s.siteUrl as string, permission: s.permissionLevel ?? "" }))
    .sort((a, b) => a.siteUrl.localeCompare(b.siteUrl, "tr"));
}

export type AnalyticsProperty = { id: string; name: string; account: string };

// Bağlı hesabın eriştiği Analytics (GA4) mülkleri. Alınamazsa null.
export async function listAnalyticsProperties(): Promise<AnalyticsProperty[] | null> {
  const accessToken = await getGoogleAccessToken();
  if (!accessToken) return null;
  const properties: AnalyticsProperty[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page++) {
    const json = await googleGet<{
      accountSummaries?: { displayName?: string; propertySummaries?: { property?: string; displayName?: string }[] }[];
      nextPageToken?: string;
    }>(`https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, accessToken);
    if (!json) return null;
    for (const account of json.accountSummaries ?? []) {
      for (const property of account.propertySummaries ?? []) {
        if (!property.property) continue;
        properties.push({ id: property.property.replace("properties/", ""), name: property.displayName || property.property, account: account.displayName ?? "" });
      }
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return properties.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}
