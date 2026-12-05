import type { Metadata } from "next";
import { ContentScreen } from "@/features/content/content-screen";

export const metadata: Metadata = { title: "İçerik taslakları" };

export default async function Page({ params }: { params: Promise<{ id: string; serviceId: string }> }) {
  const { id, serviceId } = await params;
  return <ContentScreen clientId={id} serviceId={serviceId} />;
}
