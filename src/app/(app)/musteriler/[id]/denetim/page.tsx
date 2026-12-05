import type { Metadata } from "next";
import { AuditScreen } from "@/features/content/audit-screen";

export const metadata: Metadata = { title: "Site denetimi" };
// Denetim birkaç sayfayı sırayla okur; işlem bir dakikaya kadar sürebilir.
export const maxDuration = 90;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AuditScreen clientId={id} />;
}
