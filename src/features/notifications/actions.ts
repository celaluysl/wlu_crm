"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { requireUser } from "@/lib/auth/current-user";
import { describeDbError, uuidOrNull } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

// Tek bildirimi (id verilirse) ya da okunmamışların hepsini okundu işaretler.
export async function markNotificationsRead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const id = uuidOrNull(formData, "id");
  const supabase = await createClient();
  const query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  const { error } = await (id ? query.eq("id", id) : query);
  if (error) return { error: describeDbError(error, "Bildirim işaretlenemedi.") };
  revalidatePath("/", "layout");
}
