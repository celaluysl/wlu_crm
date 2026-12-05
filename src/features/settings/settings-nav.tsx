import { NavLink } from "@/components/layout/nav-link";

export function SettingsNav() {
  return (
    <nav aria-label="Ayarlar" className="mb-6 flex gap-1 border-b border-slate-200 pb-3">
      <NavLink href="/ayarlar/listeler">Listeler</NavLink>
      <NavLink href="/ayarlar/hizmetler">Hizmet kataloğu</NavLink>
      <NavLink href="/ayarlar/yapay-zeka">Yapay zekâ</NavLink>
      <NavLink href="/ayarlar/baglantilar">Bağlantılar</NavLink>
    </nav>
  );
}

export function NoPermission() {
  return <p className="text-sm text-slate-600">Bu bölümü görmek için ayarları yönetme izni gerekir.</p>;
}
