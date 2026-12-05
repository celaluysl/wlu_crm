"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PORTAL_COOKIE, PORTAL_SESSION_SECONDS, verifyPassword } from "@/lib/portal-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type PortalSignInState = { error?: string } | undefined;

const FAILED = "Giriş yapılamadı. Kullanıcı adını ve şifreyi kontrol edin. Art arda beş hatalı denemede hesap 15 dakika kilitlenir.";

// Müşteri portalına giriş. Hesabı ekip açar; burada kayıt olunmaz.
export async function portalSignIn(_prev: PortalSignInState, formData: FormData): Promise<PortalSignInState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!username || !password) return { error: "Kullanıcı adını ve şifreyi yazın." };
  const admin = createAdminClient();
  if (!admin) return { error: "Portal şu an kullanılamıyor." };

  const valid = /^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) && password.length <= 200;
  const { data } = valid ? await admin.rpc("portal_login_lookup", { p_username: username }) : { data: null };
  const account = data?.[0] ?? null;
  const ok = await verifyPassword(password.slice(0, 200), account?.password_hash ?? null);
  if (!account) return { error: FAILED };

  const token = randomBytes(32).toString("base64url");
  const { data: opened } = await admin.rpc("portal_login_finish", {
    p_account_id: account.account_id,
    p_ok: ok,
    p_token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
  });
  if (!opened) return { error: FAILED };

  (await cookies()).set(PORTAL_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/portal",
    maxAge: PORTAL_SESSION_SECONDS,
  });
  redirect("/portal");
}

export async function portalSignOut() {
  const store = await cookies();
  const token = store.get(PORTAL_COOKIE)?.value;
  if (token && /^[A-Za-z0-9_-]{40,64}$/.test(token)) await createAdminClient()?.rpc("portal_logout", { p_token: token });
  store.set(PORTAL_COOKIE, "", { httpOnly: true, path: "/portal", maxAge: 0 });
  redirect("/portal/giris");
}
