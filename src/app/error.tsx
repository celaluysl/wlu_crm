"use client";

import { ErrorView } from "@/components/layout/error-view";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="p-6">
      <ErrorView error={error} retry={retry} />
    </main>
  );
}
