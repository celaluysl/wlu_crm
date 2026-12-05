import Link from "next/link";

export default function NotFound() {
  return (
    <main className="p-6">
      <h1 className="text-lg font-semibold text-slate-900">Sayfa bulunamadı</h1>
      <p className="mt-1 text-sm text-slate-600">Bu adreste bir sayfa yok.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-slate-900 underline underline-offset-4">
        Ana sayfaya dön
      </Link>
    </main>
  );
}
