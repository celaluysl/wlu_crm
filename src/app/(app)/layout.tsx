import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { NavLink } from "@/components/layout/nav-link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { listServiceTypesInUse } from "@/features/clients/queries";
import { countDueReminders, countUnreadNotifications, getRunningTimer } from "@/features/notifications/queries";
import { TimerChip } from "@/features/tasks/timer-chip";
import { today } from "@/lib/format";
import { getCurrentUser } from "@/lib/auth/current-user";

// Menü, bölümlere ayrılmıştır. İzin isteyen satırlarda `permission` doludur; boş kalan bölüm gösterilmez.
type NavItem = { href: string; label: string; permission?: string };
const NAV: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/", label: "Pano" },
      { href: "/bildirimler", label: "Bildirimler" },
      { href: "/gorevler", label: "Görevler" },
      { href: "/sureler", label: "Süreler" },
    ],
  },
  {
    title: "Müşteriler",
    items: [
      { href: "/musteriler", label: "Müşteriler" },
      { href: "/raporlar", label: "Raporlar" },
    ],
  },
  {
    title: "Satış",
    items: [
      { href: "/satis", label: "Satış", permission: "sales.view" },
      { href: "/teklifler", label: "Teklifler", permission: "sales.view" },
      { href: "/proformalar", label: "Proformalar", permission: "sales.view" },
    ],
  },
  {
    title: "Para",
    items: [
      { href: "/alacaklar", label: "Alacaklar", permission: "finance.view" },
      { href: "/faturalar", label: "Faturalar", permission: "finance.view" },
      { href: "/tahsilatlar", label: "Tahsilatlar", permission: "finance.view" },
      { href: "/giderler", label: "Gider ve gelir", permission: "finance.view" },
      { href: "/tedarikciler", label: "Tedarikçiler", permission: "finance.view" },
      { href: "/maaslar", label: "Maaşlar", permission: "payroll.view" },
      { href: "/kasa", label: "Kasa", permission: "finance.view" },
      { href: "/kapanis", label: "Ay kapanışı", permission: "period.close" },
      { href: "/finans", label: "Finans raporu", permission: "finance.view" },
    ],
  },
  {
    title: "Yönetim",
    items: [
      { href: "/ekip", label: "Ekip" },
      { href: "/ayarlar", label: "Ayarlar", permission: "settings.manage" },
    ],
  },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Oturum istek anında okunur; bu yüzden kabuğun tamamı Suspense sınırının arkasındadır.
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Yükleniyor…</div>}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

async function AppShell({ children }: { children: React.ReactNode }) {
  const result = await getCurrentUser();
  if (result.status === "signed-out") redirect("/giris");
  if (result.status === "closed") return <ClosedAccount />;
  const { user } = result;
  const [unreadCount, dueReminders, serviceTypes, timer] = await Promise.all([
    countUnreadNotifications(),
    countDueReminders(user.id, today()),
    listServiceTypesInUse(),
    getRunningTimer(),
  ]);
  // Menüdeki sayı: okunmamış bildirimler ve günü gelmiş hatırlatmalar.
  const unread = unreadCount + dueReminders;
  const can = (permission: string) => user.permissions.includes(permission);
  const quickLinks = [
    { href: "/gorevler#yeni-gorev", label: "Görev" },
    { href: "/bildirimler#yeni-hatirlatma", label: "Hatırlatma" },
    ...(can("clients.manage") ? [{ href: "/musteriler/yeni", label: "Müşteri" }] : []),
    ...(can("sales.view") ? [{ href: "/satis#yeni", label: "Satış fırsatı" }] : []),
    ...(can("finance.manage")
      ? [
          { href: "/tahsilatlar#yeni", label: "Tahsilat" },
          { href: "/giderler#yeni", label: "Gider" },
        ]
      : []),
  ];
  // Hizmetler bölümü: kullanılan her hizmet türü ayrı satırdır.
  const serviceGroup = {
    title: "Hizmetler",
    items: [
      { href: "/hizmetler", label: "Tüm hizmetler" },
      ...serviceTypes.map((name) => ({ href: `/hizmetler?tur=${encodeURIComponent(name)}`, label: name })),
      { href: "/hosting", label: "Hosting" },
    ] as NavItem[],
  };
  const groups = [...NAV.slice(0, 2), serviceGroup, ...NAV.slice(2)].map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || user.permissions.includes(item.permission)),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-slate-200 bg-slate-50 md:sticky md:top-0 md:h-dvh md:w-56 md:border-r md:border-b-0">
        <p className="px-4 pt-4 pb-2 text-sm font-semibold tracking-tight text-slate-900 md:pb-4">Welistup CRM</p>
        <form action="/ara" role="search" className="px-2 pb-2">
          <input
            name="q"
            type="search"
            placeholder="Müşteri, hizmet, görev ara"
            aria-label="Ara"
            className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm placeholder:text-slate-400 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
          />
        </form>
        <details className="group relative px-2 pb-2">
          <summary className="flex h-8 cursor-pointer list-none items-center justify-center rounded-md bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 [&::-webkit-details-marker]:hidden">
            + Yeni
          </summary>
          <div className="absolute right-2 left-2 z-20 mt-1 flex flex-col rounded-md border border-slate-200 bg-white py-1 shadow-lg">
            {quickLinks.map((link) => (
              <Link key={link.href} href={link.href} className="px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100">
                {link.label}
              </Link>
            ))}
          </div>
        </details>
        {timer ? <TimerChip id={timer.id} taskId={timer.taskId} title={timer.title} startedAt={timer.startedAt} /> : null}
        <nav aria-label="Ana menü" className="flex gap-1 overflow-x-auto px-2 pb-2 md:min-h-0 md:flex-1 md:flex-col md:gap-0 md:overflow-y-auto">
          {groups.map((group, index) => (
            <div key={group.title ?? index} className="flex gap-1 md:mb-3 md:flex-col md:gap-0.5">
              {group.title ? (
                <p className="hidden px-3 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase md:block">
                  {group.title}
                </p>
              ) : null}
              {group.items.map((item) => (
                <NavLink key={item.href} href={item.href}>
                  {item.label}
                  {item.href === "/bildirimler" && unread > 0 ? (
                    <span className="ml-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-xs font-semibold text-white">{unread}</span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{user.fullName || user.email}</p>
            <p className="truncate text-xs text-slate-500">{user.roles.map((r) => r.name).join(", ") || "Rol yok"}</p>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              Çıkış
            </Button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
    </div>
  );
}

function ClosedAccount() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-base font-semibold text-slate-900">Hesabınız kapalı</h1>
        <p className="mt-2 mb-5 text-sm text-slate-600">Erişim için bir ortakla ya da yöneticiyle görüşün.</p>
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            Çıkış yap
          </Button>
        </form>
      </div>
    </main>
  );
}
