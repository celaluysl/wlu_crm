import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { can, requireUser } from "@/lib/auth/current-user";
import { connectGoogleAccount, GOOGLE_CALLBACK_PATH, GOOGLE_STATE_COOKIE } from "@/lib/google";

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Google'ın izin ekranından dönülen adres: kodu yenileme anahtarına çevirir, saklar ve Bağlantılar sayfasına döner.
export async function GET(request: NextRequest) {
  const user = await requireUser();
  const { searchParams, origin } = request.nextUrl;
  const finish = (result: string) => {
    const response = NextResponse.redirect(`${origin}/ayarlar/baglantilar?google=${result}`);
    response.cookies.set(GOOGLE_STATE_COOKIE, "", { path: GOOGLE_CALLBACK_PATH, maxAge: 0 });
    return response;
  };
  if (!can(user, "settings.manage")) return finish("izin");
  const expected = request.cookies.get(GOOGLE_STATE_COOKIE)?.value;
  const state = searchParams.get("state");
  if (!expected || !state || !same(expected, state)) return finish("gecersiz");
  const code = searchParams.get("code");
  // Kullanıcı izin ekranında vazgeçtiyse kod gelmez.
  if (!code) return finish("vazgecildi");
  const result = await connectGoogleAccount(code, origin);
  if (result !== "ok") return finish(result);
  revalidatePath("/ayarlar", "layout");
  return finish("baglandi");
}
