import { NextResponse } from "next/server";
import { filterClients, listClients } from "@/features/clients/queries";
import { getCurrentUser } from "@/lib/auth/current-user";
import { today } from "@/lib/format";

// Hücre değeri: ayraç ve tırnak kaçırılır; formül gibi başlayan metin düz metne çevrilir
// (dosya Excel'de açıldığında hücrenin komut olarak çalışmaması için).
function cell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Müşteri listesini Excel'in açtığı CSV olarak indirir. Yalnızca kişinin görebildiği müşteriler yazılır.
export async function GET(request: Request) {
  const result = await getCurrentUser();
  if (result.status !== "ok") return new NextResponse("Oturum gerekli.", { status: 401 });
  const params = new URL(request.url).searchParams;
  const get = (name: string) => params.get(name) ?? "";
  const clients = filterClients(await listClients(get("q")), {
    seviye: get("seviye"),
    sektor: get("sektor"),
    sorumlu: get("sorumlu"),
    eksik: get("eksik"),
  });
  const header = [
    "Müşteri",
    "Unvan",
    "Seviye",
    "Sektör",
    "Tür",
    "Kaynak",
    "Sorumlu",
    "E-posta",
    "Telefon",
    "Adres",
    "Vergi dairesi",
    "Vergi / TC no",
    "Hizmet sayısı",
    "Kart doluluğu (%)",
    "Eksik bilgiler",
  ];
  const rows = clients.map((c) => [
    c.name,
    c.legalName,
    c.level,
    c.sector,
    c.type,
    c.source,
    c.owner,
    c.email,
    c.phone,
    c.address,
    c.taxOffice,
    c.taxNumber,
    c.serviceCount,
    c.completeness.percent,
    c.completeness.missing.join(", "),
  ]);
  // Baştaki işaret, Excel'in Türkçe harfleri doğru okuması içindir.
  const body = `﻿${[header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="musteriler-${today()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
