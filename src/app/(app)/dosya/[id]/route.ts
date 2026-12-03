import { NextResponse } from "next/server";
import { isUuid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

// Dosyayı indirir: kaydı görebilen kişiye bir dakikalık imzalı adres üretir ve oraya yönlendirir.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = new NextResponse("Dosya bulunamadı.", { status: 404 });
  if (!isUuid(id)) return notFound;
  const supabase = await createClient();
  const { data: file } = await supabase.from("files").select("bucket, path, name").eq("id", id).is("archived_at", null).maybeSingle();
  if (!file) return notFound;
  const { data, error } = await supabase.storage.from(file.bucket).createSignedUrl(file.path, 60, { download: file.name });
  if (error || !data) return notFound;
  return NextResponse.redirect(data.signedUrl);
}
