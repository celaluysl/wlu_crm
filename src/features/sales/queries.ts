import "server-only";
import { createClient } from "@/lib/supabase/server";

function check<T>(result: { data: T; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// Satış hattı uyarı eşikleri (gün).
export const LEAD_IDLE_DAYS = 10;
export const OFFER_WAIT_DAYS = 7;

const DAY = 24 * 60 * 60 * 1000;
function daysSince(value: string) {
  return Math.max(0, Math.floor((Date.now() - Date.parse(value)) / DAY));
}

// --- Lead --------------------------------------------------------------------

export async function listLeads() {
  const supabase = await createClient();
  const data = check(
    await supabase
      .from("leads")
      .select(
        "id, name, contact_name, phone, email, stage_id, client_id, created_at, updated_at, owner:profiles!leads_owner_id_fkey(full_name), client_sources(name), lead_activities(occurred_at, archived_at)",
      )
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(500),
  );
  return (data ?? []).map((lead) => ({
    // Son dokunuş: en yeni görüşme notu ya da kaydın son değişikliği.
    idleDays: daysSince(
      [lead.updated_at, ...lead.lead_activities.filter((a) => !a.archived_at).map((a) => a.occurred_at)].sort().at(-1) ?? lead.created_at,
    ),
    id: lead.id,
    name: lead.name,
    contactName: lead.contact_name,
    contact: lead.phone ?? lead.email,
    stageId: lead.stage_id,
    owner: lead.owner?.full_name ?? null,
    source: lead.client_sources?.name ?? null,
  }));
}

export async function getLead(id: string) {
  const supabase = await createClient();
  const [leadResult, activities, services, offers] = await Promise.all([
    supabase.from("leads").select("*, clients(id, name)").eq("id", id).maybeSingle(),
    supabase
      .from("lead_activities")
      .select("id, kind, body, occurred_at, author:profiles!lead_activities_created_by_fkey(full_name)")
      .eq("lead_id", id)
      .is("archived_at", null)
      .order("occurred_at", { ascending: false }),
    supabase.from("lead_services").select("id, service_id, services(name)").eq("lead_id", id),
    supabase.from("offers").select("id, number, title").eq("lead_id", id).is("archived_at", null).order("created_at", { ascending: false }),
  ]);
  const lead = check(leadResult);
  if (!lead) return null;
  return {
    lead,
    activities: check(activities) ?? [],
    services: (check(services) ?? []).map((s) => ({ id: s.id, serviceId: s.service_id, name: s.services?.name ?? "" })),
    offers: check(offers) ?? [],
  };
}

// --- Teklif ------------------------------------------------------------------

export async function listOffers() {
  const supabase = await createClient();
  const offers = check(
    await supabase
      .from("offers")
      .select(
        "id, number, title, created_at, clients(name), leads(name), owner:profiles!offers_owner_id_fkey(full_name), offer_revisions!offer_revisions_offer_id_fkey(revision_no, sent_at, valid_until)",
      )
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(500),
  ) ?? [];
  if (offers.length === 0) return [];
  const statuses = check(
    await supabase.from("offer_statuses").select("offer_id, status").in("offer_id", offers.map((o) => o.id)),
  ) ?? [];
  const day = new Date().toISOString().slice(0, 10);
  return offers.map((offer) => {
    const status = statuses.find((s) => s.offer_id === offer.id)?.status ?? "draft";
    const latest = [...offer.offer_revisions].sort((a, b) => b.revision_no - a.revision_no)[0];
    const sentAt = offer.offer_revisions.map((r) => r.sent_at).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
    // Uyarı: gönderilip cevap bekleyen, geçerliliği dolan ya da taslakta bekleyen teklif.
    const waitingDays = status === "sent" && sentAt ? daysSince(sentAt) : status === "draft" ? daysSince(offer.created_at) : 0;
    const expired = status === "sent" && Boolean(latest?.valid_until && latest.valid_until < day);
    const warning =
      expired
        ? "Geçerlilik süresi doldu"
        : status === "sent" && waitingDays >= OFFER_WAIT_DAYS
          ? `${waitingDays} gündür cevap yok`
          : status === "draft" && waitingDays >= OFFER_WAIT_DAYS
            ? `${waitingDays} gündür taslakta`
            : null;
    return {
    sentAt,
    validUntil: latest?.valid_until ?? null,
    warning,
    id: offer.id,
    number: offer.number,
    title: offer.title,
    createdAt: offer.created_at,
    party: offer.clients?.name ?? offer.leads?.name ?? "—",
    owner: offer.owner?.full_name ?? null,
    status,
    };
  });
}

export async function getOffer(id: string) {
  const supabase = await createClient();
  const offer = check(
    await supabase
      .from("offers")
      .select("*, clients(id, name, default_vat_rate), leads(id, name, client_id)")
      .eq("id", id)
      .maybeSingle(),
  );
  if (!offer) return null;
  const [revisions, status, proformas] = await Promise.all([
    supabase
      .from("offer_revisions")
      .select("id, revision_no, sent_at, valid_until, notes, offer_revision_items(*)")
      .eq("offer_id", id)
      .order("revision_no", { ascending: false }),
    supabase.from("offer_statuses").select("status").eq("offer_id", id).maybeSingle(),
    supabase.from("proformas").select("id, number, issued_at").eq("offer_id", id).is("archived_at", null),
  ]);
  return {
    offer,
    status: check(status)?.status ?? "draft",
    proformas: check(proformas) ?? [],
    revisions: (check(revisions) ?? []).map((revision) => ({
      ...revision,
      items: [...revision.offer_revision_items].sort(
        (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
      ),
    })),
  };
}

// --- Proforma ----------------------------------------------------------------

export async function listProformas() {
  const supabase = await createClient();
  return (
    check(
      await supabase
        .from("proformas")
        .select("id, number, recipient_name, issue_date, issued_at, currency, proforma_items(quantity, unit_amount, vat_rate)")
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(500),
    ) ?? []
  );
}

export async function getProforma(id: string) {
  const supabase = await createClient();
  const proforma = check(
    await supabase.from("proformas").select("*, offers(id, number), clients(id, name)").eq("id", id).maybeSingle(),
  );
  if (!proforma) return null;
  const items = check(
    await supabase.from("proforma_items").select("*").eq("proforma_id", id).order("sort_order").order("created_at"),
  );
  return { proforma, items: items ?? [] };
}

// --- Form seçenekleri --------------------------------------------------------

export async function listClientOptions() {
  const supabase = await createClient();
  const data = check(await supabase.from("clients").select("id, name").is("archived_at", null).order("name").limit(1000));
  return (data ?? []).map((c) => ({ value: c.id, label: c.name }));
}
