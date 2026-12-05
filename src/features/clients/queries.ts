import "server-only";
import { createClient } from "@/lib/supabase/server";

// Müşteri kartının doluluğu: hangi bilgiler eksik. Yüzde, dolu alanların oranıdır.
export function clientCompleteness(client: {
  legal_name: string | null;
  tax_office: string | null;
  tax_number: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  owner_id: string | null;
  client_type_id: string | null;
  level: string | null;
  sector: string | null;
  contactCount: number;
  serviceCount: number;
}) {
  const checks: [string, boolean][] = [
    ["Unvan", Boolean(client.legal_name)],
    ["Vergi dairesi", Boolean(client.tax_office)],
    ["Vergi / TC no", Boolean(client.tax_number)],
    ["E-posta", Boolean(client.email)],
    ["Telefon", Boolean(client.phone)],
    ["Adres", Boolean(client.address)],
    ["Sorumlu", Boolean(client.owner_id)],
    ["Tür", Boolean(client.client_type_id)],
    ["Seviye", Boolean(client.level)],
    ["Sektör", Boolean(client.sector)],
    ["Yetkili kişi", client.contactCount > 0],
    ["Hizmet", client.serviceCount > 0],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
  return { percent: Math.round(((checks.length - missing.length) / checks.length) * 100), missing };
}

export async function listClients(search: string) {
  const supabase = await createClient();
  let query = supabase
    .from("clients")
    .select(
      "id, name, legal_name, email, phone, address, tax_office, tax_number, owner_id, client_type_id, level, sector, client_types(name), client_sources(name), owner:profiles!clients_owner_id_fkey(full_name), client_services(id, archived_at), client_contacts(id, archived_at)",
    )
    .is("archived_at", null)
    .order("name")
    .limit(500);
  // Arama metni filtre sözdizimini bozmasın diye joker ve ayraçlar temizlenir.
  const term = search.replace(/[%_,()\\]/g, " ").trim();
  if (term) query = query.or(`name.ilike.%${term}%,legal_name.ilike.%${term}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data.map((client) => ({
    id: client.id,
    name: client.name,
    legalName: client.legal_name,
    email: client.email,
    phone: client.phone,
    type: client.client_types?.name ?? null,
    source: client.client_sources?.name ?? null,
    owner: client.owner?.full_name ?? null,
    ownerId: client.owner_id,
    level: client.level,
    sector: client.sector,
    address: client.address,
    taxOffice: client.tax_office,
    taxNumber: client.tax_number,
    serviceCount: client.client_services.filter((s) => !s.archived_at).length,
    completeness: clientCompleteness({
      ...client,
      contactCount: client.client_contacts.filter((c) => !c.archived_at).length,
      serviceCount: client.client_services.filter((s) => !s.archived_at).length,
    }),
  }));
}

export type ClientFilter = { seviye?: string; sektor?: string; sorumlu?: string; eksik?: string };

// Müşteri listesindeki süzgeçler; liste sayfası ve Excel'e aktarma aynı kuralı kullanır.
export function filterClients<T extends Awaited<ReturnType<typeof listClients>>[number]>(clients: T[], filter: ClientFilter) {
  const { seviye, sektor, sorumlu, eksik } = filter;
  return clients.filter(
    (c) =>
      (!seviye || (seviye === "yok" ? !c.level : c.level === seviye)) &&
      (!sektor || c.sector === sektor) &&
      (!sorumlu || (sorumlu === "yok" ? !c.ownerId : c.ownerId === sorumlu)) &&
      (!eksik || (eksik === "hizmet" ? c.serviceCount === 0 : c.completeness.percent < 60)),
  );
}

export async function getClient(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function listContacts(clientId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_contacts")
    .select("id, full_name, title, email, phone, is_primary")
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("is_primary", { ascending: false })
    .order("full_name");
  if (error) throw new Error(error.message);
  return data;
}

// Müşterinin hizmetleri; durum ve bugünkü fiyat görünümlerden eklenir.
// Fiyatı görme izni olmayan kullanıcıda fiyat alanı boş gelir (veritabanı kuralı).
export async function listClientServices(clientId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_services")
    .select(
      "id, name, start_date, end_date, billing_period, period_months, services(name, is_hosting), owner:profiles!client_services_owner_id_fkey(full_name)",
    )
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("start_date", { ascending: false });
  if (error) throw new Error(error.message);
  if (data.length === 0) return [];

  const ids = data.map((s) => s.id);
  const [statuses, prices] = await Promise.all([
    supabase.from("client_service_statuses").select("client_service_id, status").in("client_service_id", ids),
    supabase
      .from("client_service_current_prices")
      .select("client_service_id, amount, currency, account_kind, vat_rate")
      .in("client_service_id", ids),
  ]);
  if (statuses.error) throw new Error(statuses.error.message);
  if (prices.error) throw new Error(prices.error.message);

  return data.map((service) => ({
    id: service.id,
    name: service.name || service.services?.name || "",
    type: service.services?.name ?? "",
    isHosting: service.services?.is_hosting ?? false,
    startDate: service.start_date,
    endDate: service.end_date,
    billingPeriod: service.billing_period,
    periodMonths: service.period_months,
    owner: service.owner?.full_name ?? null,
    status: statuses.data.find((s) => s.client_service_id === service.id)?.status ?? "active",
    price: prices.data.find((p) => p.client_service_id === service.id) ?? null,
  }));
}

export async function getClientService(id: string) {
  const supabase = await createClient();
  const [{ data, error }, status, prices, members, pauses, hosting] = await Promise.all([
    supabase
      .from("client_services")
      .select("*, services(name, is_hosting, default_vat_rate), clients(id, name, default_vat_rate)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("client_service_statuses").select("status").eq("client_service_id", id).maybeSingle(),
    supabase
      .from("client_service_prices")
      .select("id, valid_from, amount, currency, account_kind, vat_rate, amount_includes_vat")
      .eq("client_service_id", id)
      .is("archived_at", null)
      .order("valid_from", { ascending: false }),
    supabase
      .from("client_service_members")
      .select("id, profile_id, profiles!client_service_members_profile_id_fkey(full_name, email)")
      .eq("client_service_id", id),
    supabase
      .from("client_service_pauses")
      .select("id, paused_from, resumed_on, reason")
      .eq("client_service_id", id)
      .is("archived_at", null)
      .order("paused_from", { ascending: false }),
    supabase.from("hosting_details").select("*").eq("client_service_id", id).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!data) return null;
  for (const result of [status, prices, members, pauses, hosting]) {
    if (result.error) throw new Error(result.error.message);
  }

  return {
    service: data,
    status: status.data?.status ?? "active",
    prices: prices.data ?? [],
    members: (members.data ?? []).map((m) => ({
      id: m.id,
      profileId: m.profile_id,
      name: m.profiles?.full_name || m.profiles?.email || "",
    })),
    pauses: pauses.data ?? [],
    hosting: hosting.data,
  };
}

// Form seçenekleri
export async function listActiveProfiles() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("is_active", true)
    .is("archived_at", null)
    .order("full_name");
  if (error) throw new Error(error.message);
  return data.map((p) => ({ value: p.id, label: p.full_name || p.email }));
}

export async function listCatalog() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, default_billing_period, default_vat_rate, is_hosting")
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

// Bütün müşterilerin hizmetleri (hizmet ve hosting listeleri için). Fiyatı yalnızca görme izni olan görür.
export async function listAllServices() {
  const supabase = await createClient();
  // Üç sorgu birlikte gider; veritabanı uzakta olduğu için sırayla gitmeleri sayfayı belirgin yavaşlatır.
  const [{ data, error }, statuses, prices] = await Promise.all([
    supabase
    .from("client_services")
    .select(
      "id, client_id, name, start_date, end_date, billing_period, period_months, is_white_label, payment_due_days, bills_at, report_required, services(name, is_hosting, is_seo), clients(name), owner:profiles!client_services_owner_id_fkey(full_name), hosting_details(id, domain, renewal_date, notes)",
    )
    .is("archived_at", null)
    .limit(2000),
    supabase.from("client_service_statuses").select("client_service_id, status"),
    supabase.from("client_service_current_prices").select("client_service_id, amount, currency, account_kind"),
  ]);
  if (error) throw new Error(error.message);
  if (statuses.error) throw new Error(statuses.error.message);
  if (prices.error) throw new Error(prices.error.message);
  const statusById = new Map(statuses.data.map((s) => [s.client_service_id, s.status]));
  const priceById = new Map(prices.data.map((p) => [p.client_service_id, p]));

  return data
    .map((row) => {
      const hosting = Array.isArray(row.hosting_details) ? row.hosting_details[0] : row.hosting_details;
      return {
        id: row.id,
        clientId: row.client_id,
        client: row.clients?.name ?? "",
        name: row.name || row.services?.name || "",
        type: row.services?.name ?? "",
        isHosting: row.services?.is_hosting ?? false,
        isSeo: row.services?.is_seo ?? false,
        reportRequired: row.report_required,
        startDate: row.start_date,
        endDate: row.end_date,
        billingPeriod: row.billing_period,
        periodMonths: row.period_months,
        isWhiteLabel: row.is_white_label,
        paymentDueDays: row.payment_due_days,
        billsAt: row.bills_at,
        owner: row.owner?.full_name ?? null,
        status: statusById.get(row.id) ?? "active",
        price: priceById.get(row.id) ?? null,
        hostingId: hosting?.id ?? null,
        domain: hosting?.domain ?? null,
        renewalDate: hosting?.renewal_date ?? null,
        hostingNotes: hosting?.notes ?? null,
      };
    })
    .sort((a, b) => a.client.localeCompare(b.client, "tr") || a.name.localeCompare(b.name, "tr"));
}

// Menü için: süren hizmeti olan hizmet türleri (hosting hariç), adet sırasıyla.
export async function listServiceTypesInUse() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_services")
    .select("end_date, services(name, is_hosting)")
    .is("archived_at", null)
    .limit(2000);
  if (error) throw new Error(error.message);
  const day = new Date().toISOString().slice(0, 10);
  const counts = new Map<string, number>();
  for (const row of data) {
    if (!row.services || row.services.is_hosting) continue;
    if (row.end_date && row.end_date < day) continue;
    counts.set(row.services.name, (counts.get(row.services.name) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr")).map(([name]) => name);
}

export async function listInteractions(clientId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_interactions")
    .select("id, kind, occurred_on, summary, next_step, created_by, person:profiles!client_interactions_profile_id_fkey(full_name, email)")
    .eq("client_id", clientId)
    .is("archived_at", null)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    occurredOn: row.occurred_on,
    summary: row.summary,
    nextStep: row.next_step,
    createdBy: row.created_by,
    person: row.person?.full_name || row.person?.email || "—",
  }));
}
