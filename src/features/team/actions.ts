"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/ui/action-form";
import { can, requireUser } from "@/lib/auth/current-user";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_PERMISSION = "Bu işlem için izniniz yok.";

function uuid(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? "");
  return UUID.test(value) ? value : null;
}

// Yetkiyi veritabanı kuralları denetler; buradaki denetimler yalnızca anlaşılır hata vermek içindir.

export async function assignRole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const profileId = uuid(formData, "profile_id");
  const roleId = uuid(formData, "role_id");
  if (!profileId || !roleId) return { error: "Bir rol seçin." };
  if (profileId === user.id) return { error: "Kendi rolünüzü değiştiremezsiniz." };

  const supabase = await createClient();
  const { error } = await supabase.from("profile_roles").insert({ profile_id: profileId, role_id: roleId });
  if (error) {
    if (error.code === "23505") return { error: "Bu rol zaten verilmiş." };
    if (error.code === "42501") return { error: NO_PERMISSION };
    return { error: "Rol verilemedi." };
  }
  revalidatePath("/ekip");
}

export async function removeRole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const assignmentId = uuid(formData, "assignment_id");
  if (!assignmentId) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("profile_roles").delete().eq("id", assignmentId).select("id");
  if (error) return { error: error.code === "42501" ? NO_PERMISSION : "Rol alınamadı." };
  // Kural satırı göstermiyorsa silme sessizce sıfır satır döner.
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ekip");
}

export async function setActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const profileId = uuid(formData, "profile_id");
  const active = formData.get("active") === "true";
  if (!profileId) return { error: "Geçersiz istek." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", profileId)
    .select("id");
  if (error) return { error: error.code === "42501" ? error.message : "Hesap durumu değiştirilemedi." };
  if (data.length === 0) return { error: NO_PERMISSION };
  revalidatePath("/ekip");
}

// --- Yönetici anahtarıyla çalışan işlemler -----------------------------------
// Bu işlemler veritabanı kurallarını atlar; izin burada, kullanıcının kendi
// oturumuyla okunan izinlerden denetlenir.

export type LinkState = { error?: string; link?: string; label?: string } | undefined;

const NO_KEY = "Sunucuda SUPABASE_SECRET_KEY tanımlı değil.";

export async function inviteMember(_prev: LinkState, formData: FormData): Promise<LinkState> {
  const user = await requireUser();
  if (!can(user, "team.manage")) return { error: NO_PERMISSION };

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const roleId = uuid(formData, "role_id");
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Ad ve geçerli bir e-posta gerekli." };
  }

  const admin = createAdminClient();
  if (!admin) return { error: NO_KEY };

  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { full_name: fullName } },
  });
  if (error || !data.user || !data.properties?.hashed_token) {
    return {
      error: error?.code === "email_exists" ? "Bu e-postayla bir hesap zaten var." : "Davet oluşturulamadı.",
    };
  }

  // Rol, davet edenin kendi oturumuyla verilir; izni yoksa veritabanı reddeder.
  let roleNote = "";
  if (roleId) {
    const supabase = await createClient();
    const { error: roleError } = await supabase
      .from("profile_roles")
      .insert({ profile_id: data.user.id, role_id: roleId });
    if (roleError) roleNote = " Rol verilemedi; ekip listesinden verin.";
  }

  revalidatePath("/ekip");
  const origin = await getSiteUrl();
  return {
    link: `${origin}/auth/confirm?token_hash=${data.properties.hashed_token}&type=invite`,
    label: `${fullName} için davet bağlantısı hazır.${roleNote}`,
  };
}

export async function createPasswordLink(_prev: LinkState, formData: FormData): Promise<LinkState> {
  const user = await requireUser();
  if (!can(user, "users.reset_password")) return { error: NO_PERMISSION };
  const profileId = uuid(formData, "profile_id");
  if (!profileId) return { error: "Geçersiz istek." };

  // E-postayı istemciden almıyoruz; kullanıcının görebildiği profilden okuyoruz.
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", profileId)
    .maybeSingle();
  if (!profile?.email) return { error: "Kişi bulunamadı." };

  const admin = createAdminClient();
  if (!admin) return { error: NO_KEY };

  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: profile.email });
  if (error || !data.properties?.hashed_token) return { error: "Bağlantı oluşturulamadı." };

  const origin = await getSiteUrl();
  return {
    link: `${origin}/auth/confirm?token_hash=${data.properties.hashed_token}&type=recovery`,
    label: `${profile.full_name || profile.email} için şifre bağlantısı hazır.`,
  };
}

// Kişinin giriş e-postasını değiştirir. Doğrulama e-postası gönderilmez; yeni adres hemen geçerli olur.
export async function changeEmail(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!can(user, "team.manage")) return { error: NO_PERMISSION };
  const profileId = uuid(formData, "profile_id");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!profileId) return { error: "Geçersiz istek." };
  if (profileId === user.id) return { error: "Kendi e-postanızı buradan değiştiremezsiniz." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Geçerli bir e-posta yazın." };

  const admin = createAdminClient();
  if (!admin) return { error: NO_KEY };
  const { error } = await admin.auth.admin.updateUserById(profileId, { email, email_confirm: true });
  if (error) {
    return { error: error.code === "email_exists" ? "Bu e-postayla bir hesap zaten var." : "E-posta değiştirilemedi." };
  }
  revalidatePath("/ekip");
  return { success: "E-posta değiştirildi." };
}
