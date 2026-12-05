import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { can, requireUser } from "@/lib/auth/current-user";
import { GOOGLE_CALLBACK_PATH, GOOGLE_STATE_COOKIE, googleAuthUrl } from "@/lib/google";

// "Google hesabını bağla" düğmesinin gittiği adres: kullanıcıyı Google'ın izin ekranına yönlendirir.
// Dönüşte isteğin buradan başladığını doğrulamak için tek kullanımlık bir değer çereze yazılır.
export async function GET(request: NextRequest) {
  const user = await requireUser();
  const origin = request.nextUrl.origin;
  const back = `${origin}/ayarlar/baglantilar`;
  if (!can(user, "settings.manage")) return NextResponse.redirect(back);
  const state = randomBytes(24).toString("base64url");
  const url = await googleAuthUrl(origin, state);
  if (!url) return NextResponse.redirect(`${back}?google=eksik`);
  const response = NextResponse.redirect(url);
  response.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: GOOGLE_CALLBACK_PATH,
    maxAge: 600,
  });
  return response;
}
