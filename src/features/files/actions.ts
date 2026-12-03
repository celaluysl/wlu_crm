"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { describeDbError, NO_PERMISSION, text, uuidOrNull } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "files";
const MAX_BYTES = 20 * 1024 * 1024;
// Dosya bağlanabilen kayıt türleri ve sayfaları.
const ENTITY_PATHS: Record<string, string> = { clients: "/musteriler", tasks: "/gorevler" };

export async function uploadFile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const entityTable = text(formData, "entity_table");
  const entityId = uuidOrNull(formData, "entity_id");
  const file = formData.get("file");
  if (!entityId || !(entityTable in ENTITY_PATHS)) return { error: "Geçersiz istek." };
  if (!(file instanceof File) || file.size === 0) return { error: "Dosya seçin." };
  if (file.size > MAX_BYTES) return { error: "Dosya 20 MB'tan büyük olamaz." };

  // Depodaki ad rastgeledir; dosyanın gerçek adı kayıtta tutulur.
  const extension = /\.([a-zA-Z0-9]{1,8})$/.exec(file.name)?.[1]?.toLowerCase();
  const path = `${entityTable}/${entityId}/${crypto.randomUUID()}${extension ? `.${extension}` : ""}`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (uploadError) return { error: `Dosya yüklenemedi: ${uploadError.message}` };

  const { error } = await supabase.from("files").insert({
    bucket: BUCKET,
    path,
    name: file.name.slice(0, 200),
    mime_type: file.type || null,
    size_bytes: file.size,
    entity_table: entityTable,
    entity_id: entityId,
  });
  if (error) return { error: describeDbError(error, "Dosya kaydı yazılamadı.") };
  revalidatePath(`${ENTITY_PATHS[entityTable]}/${entityId}`);
  return { success: "Dosya yüklendi." };
}

// Dosya silinmez; kaydı arşivlenir ve artık indirilemez.
export async function archiveFile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  if (!id) return { error: "Geçersiz istek." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("files")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .select("entity_table, entity_id");
  if (error) return { error: describeDbError(error, "Dosya kaldırılamadı.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  const base = ENTITY_PATHS[data[0].entity_table];
  if (base) revalidatePath(`${base}/${data[0].entity_id}`);
}
