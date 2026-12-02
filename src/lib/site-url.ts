import "server-only";
import { headers } from "next/headers";

// Bağlantı üretirken kullanılan site adresi. Canlıda NEXT_PUBLIC_SITE_URL ile sabitlenir.
export async function getSiteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}
