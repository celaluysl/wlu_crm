"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { describeDbError, intOrNull, NO_PERMISSION, textOrNull, uuidOrNull } from "@/lib/forms";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const DAY = 24 * 60 * 60 * 1000;
export type PortalLinkState = { link?: string; error?: string } | undefined;

// Müşteri için portal bağlantısı açar. Bağlantı yalnızca bu yanıtta görünür; veritabanında özeti durur.
export async function createPortalLink(_prev: PortalLinkState, formData: FormData): Promise<PortalLinkState> {
  await requireUser();
  const clientId = uuidOrNull(formData, "client_id");
  if (!clientId) return { error: "Geçersiz istek." };
  const days = Math.min(365, Math.max(1, intOrNull(formData, "days") ?? 90));
  const token = randomBytes(32).toString("base64url");
  const supabase = await createClient();
  const { error } = await supabase.from("portal_links").insert({
    client_id: clientId,
    label: textOrNull(formData, "label"),
    token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
    show_finance: formData.get("show_finance") === "on",
    expires_at: new Date(Date.now() + days * DAY).toISOString(),
  });
  if (error) return { error: describeDbError(error, "Bağlantı açılamadı.") };
  revalidatePath(`/musteriler/${clientId}`);
  return { link: `${await getSiteUrl()}/portal/${token}` };
}

// Bağlantıyı kapatır, süresini uzatır ya da para bilgisini açıp kapatır.
export async function updatePortalLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const clientId = uuidOrNull(formData, "client_id");
  if (!id || !clientId) return { error: "Geçersiz istek." };
  const intent = formData.get("intent");
  const values =
    intent === "revoke"
      ? { revoked_at: new Date().toISOString() }
      : intent === "extend"
        ? { expires_at: new Date(Date.now() + 90 * DAY).toISOString() }
        : { show_finance: intent === "finance_on" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("portal_links").update(values).eq("id", id).is("revoked_at", null).select("id");
  if (error) return { error: describeDbError(error, "Bağlantı güncellenemedi.") };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath(`/musteriler/${clientId}`);
}
