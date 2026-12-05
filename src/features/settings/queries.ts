import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ListKey } from "./lists";

export type ListItem = { id: string; name: string; sortOrder: number; outcome?: string };

export async function listItems(list: ListKey): Promise<ListItem[]> {
  const supabase = await createClient();
  // Dört liste tablosu aynı sütunları taşır; tip için biri seçilir.
  const { data, error } = await supabase
    .from(list as "lead_stages")
    .select("*")
    .is("archived_at", null)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data.map((row) => ({ id: row.id, name: row.name, sortOrder: row.sort_order, outcome: row.outcome }));
}

export async function listServices() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, description, category_id, default_billing_period, default_vat_rate, is_hosting, is_seo")
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}
