import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Oturum açmadan görülebilen adresler.
// "/portal": müşteriye verilen bağlantıyla açılan sayfa; erişimi adresteki anahtar belirler.
const PUBLIC_PATHS = ["/giris", "/sifremi-unuttum", "/auth", "/portal"];

export async function updateSession(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Supabase, izinli listede olmayan dönüş adresi yerine site kökünü kullanır.
  // E-postadaki bağlantı köke düşerse kodu doğru adrese taşırız.
  // Google bağlantısının dönüş adresi de "code" taşır; o Supabase'in kodu değildir, dokunulmaz.
  const code = searchParams.get("code");
  if (code && !pathname.startsWith("/auth/") && pathname !== "/ayarlar/baglantilar/google/donus") {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    url.search = "";
    url.searchParams.set("code", code);
    url.searchParams.set("next", "/sifre-belirle");
    return NextResponse.redirect(url);
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // createServerClient ile getClaims arasına kod girmemeli; oturumlar rastgele düşebilir.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/giris";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
