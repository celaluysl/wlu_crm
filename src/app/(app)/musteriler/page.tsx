import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonClass } from "@/components/ui/button";
import { Empty } from "@/components/ui/card";
import { listClients } from "@/features/clients/queries";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Müşteriler" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const { q = "" } = await searchParams;
  const clients = await listClients(q);

  return (
    <>
      <PageHeader title="Müşteriler" description={`${clients.length} müşteri`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form className="flex flex-1 gap-2" role="search">
          <input
            name="q"
            defaultValue={q}
            placeholder="Ad ya da unvan ara"
            aria-label="Müşteri ara"
            className="h-10 min-w-0 flex-1 rounded-md border border-slate-300 px-3 text-sm sm:max-w-xs"
          />
          <Button type="submit" variant="secondary">
            Ara
          </Button>
        </form>
        {can(user, "clients.manage") ? (
          <Link href="/musteriler/yeni" className={buttonClass("primary")}>
            Yeni müşteri
          </Link>
        ) : null}
      </div>

      {clients.length === 0 ? (
        <Empty>{q ? "Aramayla eşleşen müşteri yok." : "Henüz müşteri yok."}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">Müşteri</th>
                <th className="px-3 py-2 font-medium">Tür</th>
                <th className="px-3 py-2 font-medium">Sorumlu</th>
                <th className="px-3 py-2 font-medium">İletişim</th>
                <th className="px-3 py-2 text-right font-medium">Hizmet</th>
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
                  <td className="px-3 py-2 text-slate-700">{client.type ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.owner ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-700">{client.phone ?? client.email ?? "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{client.serviceCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
