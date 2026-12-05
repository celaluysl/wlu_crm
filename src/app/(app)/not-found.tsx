import Link from "next/link";

// Olmayan ya da görme izniniz bulunmayan bir kayıt açıldığında gösterilir; menü yerinde kalır.
export default function NotFound() {
  return (
    <div className="max-w-xl">
      <h1 className="text-lg font-semibold text-slate-900">Sayfa bulunamadı</h1>
      <p className="mt-1 text-sm text-slate-600">Aradığınız kayıt yok, kaldırılmış ya da görme izniniz bulunmuyor.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-slate-900 underline underline-offset-4">
        Panoya dön
      </Link>
    </div>
  );
}
