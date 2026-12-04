import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonClass } from "@/components/ui/button";
import { Badge, Empty } from "@/components/ui/card";
import { filterClients, listClients } from "@/features/clients/queries";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Müşteriler" };

type Params = { q?: string; seviye?: string; sektor?: string; sorumlu?: string; eksik?: string };

const LEVEL_CLASS: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800",
  B: "bg-sky-100 text-sky-800",
  C: "bg-slate-200 text-slate-700",
};

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser();
  const { q = "", seviye = "", sektor = "", sorumlu = "", eksik = "" } = await searchParams;
  const all = await listClients(q);
  const sectors = [...new Set(all.map((c) => c.sector).filter((s): s is string => Boolean(s)))].sort((a, b) => a.localeCompare(b, "tr"));
  const owners = [...new Map(all.filter((c) => c.ownerId).map((c) => [c.ownerId as string, c.owner ?? ""])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1], "tr"),
  );
  const clients = filterClients(all, { seviye, sektor, sorumlu, eksik });
  const noOwner = all.filter((c) => !c.ownerId).length;
  const noService = all.filter((c) => c.serviceCount === 0).length;
  const thin = all.filter((c) => c.completeness.percent < 60).length;
  const filtered = Boolean(seviye || sektor || sorumlu || eksik);
  const exportQuery = new URLSearchParams(
    Object.entries({ q, seviye, sektor, sorumlu, eksik }).filter(([, value]) => value),
  ).toString();
  const selectClass = "h-10 rounded-md border border-slate-300 bg-white px-2 text-sm";
  const tile = "rounded-lg border border-slate-200 px-4 py-3 hover:bg-slate-50";

  return (
    <>
      <PageHeader title="Müşteriler" description={filtered || q ? `${clients.length} / ${all.length} müşteri` : `${all.length} müşteri`} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/musteriler" className={tile}>
          <p className="text-xs text-slate-500">Müşteri</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{all.length}</p>
        </Link>
        <Link href="/musteriler?sorumlu=yok" className={tile}>
          <p className="text-xs text-slate-500">Sorumlusu olmayan</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${noOwner > 0 ? "text-rose-700" : "text-slate-900"}`}>{noOwner}</p>
        </Link>
        <Link href="/musteriler?eksik=hizmet" className={tile}>
          <p className="text-xs text-slate-500">Hizmeti olmayan</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${noService > 0 ? "text-amber-700" : "text-slate-900"}`}>{noService}</p>
        </Link>
        <Link href="/musteriler?eksik=kart" className={tile}>
          <p className="text-xs text-slate-500">Kartı %60’ın altında dolu</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${thin > 0 ? "text-amber-700" : "text-slate-900"}`}>{thin}</p>
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form className="flex flex-1 flex-wrap gap-2" role="search">
          <input
            name="q"
            defaultValue={q}
            placeholder="Ad ya da unvan ara"
            aria-label="Müşteri ara"
            className="h-10 min-w-0 flex-1 rounded-md border border-slate-300 px-3 text-sm sm:max-w-xs"
          />
          <select name="seviye" defaultValue={seviye} aria-label="Seviye" className={selectClass}>
            <option value="">Her seviye</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="yok">Seviyesi yok</option>
          </select>
          <select name="sektor" defaultValue={sektor} aria-label="Sektör" className={selectClass}>
            <option value="">Her sektör</option>
            {sectors.map((sector) => (
              <option key={sector} value={sector}>
                {sector}
              </option>
            ))}
          </select>
          <select name="sorumlu" defaultValue={sorumlu} aria-label="Sorumlu" className={selectClass}>
            <option value="">Her sorumlu</option>
            {owners.map(([ownerId, name]) => (
              <option key={ownerId} value={ownerId}>
                {name}
              </option>
            ))}
            <option value="yok">Sorumlusu yok</option>
          </select>
          <Button type="submit" variant="secondary">
            Süz
          </Button>
          {filtered || q ? (
            <Link href="/musteriler" className={buttonClass("ghost")}>
              Temizle
            </Link>
          ) : null}
        </form>
        <a href={`/musteriler/disa-aktar${exportQuery ? `?${exportQuery}` : ""}`} className={buttonClass("secondary")}>
          Excel’e aktar
        </a>
        {can(user, "clients.manage") ? (
          <Link href="/musteriler/yeni" className={buttonClass("primary")}>
            Yeni müşteri
          </Link>
        ) : null}
      </div>

      {clients.length === 0 ? (
        <Empty>{q || filtered ? "Aramayla eşleşen müşteri yok." : "Henüz müşteri yok."}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">Müşteri</th>
                <th className="px-3 py-2 font-medium">Seviye</th>
                <th className="px-3 py-2 font-medium">Sektör</th>
                <th className="px-3 py-2 font-medium">Tür</th>
                <th className="px-3 py-2 font-medium">Sorumlu</th>
                <th className="px-3 py-2 font-medium">İletişim</th>
                <th className="px-3 py-2 text-right font-medium">Hizmet</th>
                <th className="px-3 py-2 text-right font-medium">Doluluk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {clients.map((client) => (
                <tr key={client.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2">
                    <Link href={`/musteriler/${client.id}`} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                      {client.name}
                    </Link>
                    {client.legalName ? <p className="text-xs text-slate-500">{client.legalName}</p> : null}
                  </td>
                  <td className="px-3 py-2">{client.level ? <Badge className={LEVEL_CLASS[client.level]}>{client.level}</Badge> : "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.sector ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.type ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.owner ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.phone ?? client.email ?? "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{client.serviceCount}</td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${client.completeness.percent < 60 ? "text-amber-700" : "text-slate-700"}`}
                    title={client.completeness.missing.length > 0 ? `Eksik: ${client.completeness.missing.join(", ")}` : "Bütün bilgiler girilmiş"}
                  >
                    %{client.completeness.percent}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
