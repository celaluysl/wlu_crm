import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Card, Empty } from "@/components/ui/card";
import { TASK_STATUS } from "@/features/tasks/labels";
import { requireUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ara" };

// Müşteri, yetkili, hizmet (alan adı) ve görevlerde arar. Herkes yalnızca görebildiği kayıtları bulur.
async function search(term: string) {
  const supabase = await createClient();
  // Aranan metindeki özel karakterler kalıp sayılmasın.
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const [byName, byLegal, contacts, services, tasks] = await Promise.all([
    supabase.from("clients").select("id, name, legal_name").is("archived_at", null).ilike("name", like).limit(20),
    supabase.from("clients").select("id, name, legal_name").is("archived_at", null).ilike("legal_name", like).limit(20),
    supabase.from("client_contacts").select("id, full_name, client_id, clients(name)").is("archived_at", null).ilike("full_name", like).limit(20),
    supabase
      .from("client_services")
      .select("id, name, client_id, services(name), clients(name)")
      .is("archived_at", null)
      .ilike("name", like)
      .limit(30),
    supabase.from("tasks").select("id, title, status, clients(name)").is("archived_at", null).ilike("title", like).limit(30),
  ]);
  for (const result of [byName, byLegal, contacts, services, tasks]) {
    if (result.error) throw new Error(result.error.message);
  }
  const clients = [...(byName.data ?? []), ...(byLegal.data ?? [])].filter(
    (row, index, all) => all.findIndex((other) => other.id === row.id) === index,
  );
  return { clients, contacts: contacts.data ?? [], services: services.data ?? [], tasks: tasks.data ?? [] };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const term = ((await searchParams).q ?? "").trim().slice(0, 80);
  const results = term.length >= 2 ? await search(term) : null;
  const total = results ? results.clients.length + results.contacts.length + results.services.length + results.tasks.length : 0;
  const row = "flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50";

  return (
    <>
      <PageHeader title="Ara" description="Müşteri, yetkili, hizmet (alan adı) ve görevlerde arar." />
      <form action="/ara" className="mb-6 flex max-w-xl gap-2">
        <input
          name="q"
          type="search"
          defaultValue={term}
          placeholder="En az 2 harf yazın"
          aria-label="Aranacak metin"
          autoFocus
          className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
        />
        <button type="submit" className="h-10 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">
          Ara
        </button>
      </form>

      {!results ? (
        <Empty>Aramak için en az 2 harf yazın.</Empty>
      ) : total === 0 ? (
        <Empty>“{term}” için sonuç bulunamadı.</Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {results.clients.length > 0 ? (
            <Card title={`Müşteriler (${results.clients.length})`}>
              <ul className="divide-y divide-slate-200 text-sm">
                {results.clients.map((client) => (
                  <li key={client.id}>
                    <Link href={`/musteriler/${client.id}`} className={row}>
                      <span className="font-medium text-slate-900">{client.name}</span>
                      <span className="text-xs text-slate-500">{client.legal_name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {results.services.length > 0 ? (
            <Card title={`Hizmetler (${results.services.length})`}>
              <ul className="divide-y divide-slate-200 text-sm">
                {results.services.map((service) => (
                  <li key={service.id}>
                    <Link href={`/musteriler/${service.client_id}/hizmetler/${service.id}`} className={row}>
                      <span className="font-medium text-slate-900">
                        {service.name}
                        <span className="ml-2 font-normal text-slate-500">{service.services?.name}</span>
                      </span>
                      <span className="text-xs text-slate-500">{service.clients?.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {results.contacts.length > 0 ? (
            <Card title={`Yetkililer (${results.contacts.length})`}>
              <ul className="divide-y divide-slate-200 text-sm">
                {results.contacts.map((contact) => (
                  <li key={contact.id}>
                    <Link href={`/musteriler/${contact.client_id}`} className={row}>
                      <span className="font-medium text-slate-900">{contact.full_name}</span>
                      <span className="text-xs text-slate-500">{contact.clients?.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {results.tasks.length > 0 ? (
            <Card title={`Görevler (${results.tasks.length})`}>
              <ul className="divide-y divide-slate-200 text-sm">
                {results.tasks.map((task) => (
                  <li key={task.id}>
                    <Link href={`/gorevler/${task.id}`} className={row}>
                      <span className="font-medium text-slate-900">{task.title}</span>
                      <span className="flex items-center gap-2 text-xs text-slate-500">
                        {task.clients?.name}
                        <Badge className={TASK_STATUS[task.status]?.className}>{TASK_STATUS[task.status]?.label}</Badge>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </>
  );
}
