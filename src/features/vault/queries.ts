import "server-only";
import { createClient } from "@/lib/supabase/server";

export const CREDENTIAL_KINDS = [
  { value: "site", label: "Site paneli" },
  { value: "hosting", label: "Hosting / alan adı" },
  { value: "ads", label: "Reklam hesabı" },
  { value: "analytics", label: "Analytics / Search Console" },
  { value: "social", label: "Sosyal medya" },
  { value: "email", label: "E-posta" },
  { value: "other", label: "Diğer" },
];

// Müşterinin kasa kayıtları. Şifrenin kendisi burada yoktur; "Göster" ile ayrıca istenir.
export async function listCredentials(clientId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_credentials")
    .select("id, kind, title, url, username, notes, updated_at")
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("title");
  if (error) throw new Error(error.message);
  return data;
}

// Son bakışlar: kim, hangi kayda, ne zaman. Yalnızca kasayı yönetenler görür.
export async function listCredentialViews(clientId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("credential_access_logs")
    .select("id, created_at, client_credentials!inner(title, client_id), profiles(full_name, email)")
    .eq("client_credentials.client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    id: row.id,
    at: row.created_at,
    title: row.client_credentials.title,
    who: row.profiles?.full_name || row.profiles?.email || "—",
  }));
}
