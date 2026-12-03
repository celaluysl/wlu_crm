"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

// Menü satırı. Adreste "tur" gibi bir parametre varsa satır yalnızca o parametreyle eşleşince seçili görünür;
// böylece "Tüm hizmetler" ile "SEO" aynı sayfada olsa da ayrı ayrı işaretlenir.
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [path, query] = href.split("?");
  const wanted = new URLSearchParams(query ?? "").get("tur");
  const current = searchParams.get("tur");
  const pathActive = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
  const active = pathActive && (path === "/hizmetler" && pathname === "/hizmetler" ? wanted === current : true);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
        active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-200/70"
      }`}
    >
      {children}
    </Link>
  );
}
