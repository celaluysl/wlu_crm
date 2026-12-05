import type { Metadata } from "next";
import { ContentScreen } from "@/features/content/content-screen";

export const metadata: Metadata = { title: "İçerik taslakları" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ContentScreen clientId={id} />;
}
