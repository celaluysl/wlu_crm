import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  fullName: string;
  email: string;
  roles: { key: string; name: string }[];
  permissions: string[];
};

type Result =
  | { status: "signed-out" }
  // Oturum geçerli ama hesap kapatılmış: veritabanı kendi profilini bile göstermez.
  | { status: "closed" }
  | { status: "ok"; user: CurrentUser };

// İstek başına bir kez okunur. İzinler buradan yalnızca ekranı biçimlendirmek için kullanılır;
// asıl denetim veritabanı kurallarındadır.
export const getCurrentUser = cache(async (): Promise<Result> => {
  // Oturum doğrulaması saate bakar (anahtarın süresi); ön hazırlıkta değil, istek anında çalışmalıdır.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { status: "signed-out" };

  const [profileResult, rolesResult] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email").eq("id", userId).maybeSingle(),
    supabase
      .from("profile_roles")
      .select("roles(key, name, archived_at, role_permissions(permissions(key)))")
      .eq("profile_id", userId),
  ]);

  if (profileResult.error) throw new Error(profileResult.error.message);
  if (rolesResult.error) throw new Error(rolesResult.error.message);
  if (!profileResult.data) return { status: "closed" };

  const roles = (rolesResult.data ?? [])
    .map((row) => row.roles)
    .filter((role) => role && !role.archived_at);

  const permissions = new Set<string>();
  for (const role of roles) {
    for (const rp of role.role_permissions) {
      if (rp.permissions) permissions.add(rp.permissions.key);
    }
  }

  return {
    status: "ok",
    user: {
      id: profileResult.data.id,
      fullName: profileResult.data.full_name,
      email: profileResult.data.email,
      roles: roles.map((role) => ({ key: role.key, name: role.name })),
      permissions: [...permissions].sort(),
    },
  };
});

// Sayfa ve işlemlerde kullanılır: oturum yoksa girişe yollar.
export async function requireUser(): Promise<CurrentUser> {
  const result = await getCurrentUser();
  if (result.status !== "ok") redirect("/giris");
  return result.user;
}

export function can(user: CurrentUser, permission: string) {
  return user.permissions.includes(permission);
}
