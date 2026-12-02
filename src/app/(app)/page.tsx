import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Pano" };

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title={`Hoş geldin${user.fullName ? `, ${user.fullName}` : ""}`} />
      <section className="max-w-xl rounded-lg border border-slate-200 p-4">
        <h2 className="text-sm font-semibold text-slate-900">Hesabın</h2>
        <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
          <dt className="text-slate-500">E-posta</dt>
          <dd className="truncate">{user.email}</dd>
          <dt className="text-slate-500">Roller</dt>
          <dd>{user.roles.map((r) => r.name).join(", ") || "Rol yok"}</dd>
          <dt className="text-slate-500">İzin sayısı</dt>
          <dd>{user.permissions.length}</dd>
        </dl>
      </section>
    </>
  );
}
