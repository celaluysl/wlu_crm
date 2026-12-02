import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

// Gizli anahtarla çalışan yönetici istemcisi. Veritabanı kurallarını (RLS) ATLAR;
// bu yüzden çağıran her işlem önce kullanıcının iznini kendisi denetlemek zorundadır.
// Anahtar yoksa null döner.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
