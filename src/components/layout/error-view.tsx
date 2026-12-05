"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// Beklenmeyen hatada gösterilen ekran. Hatanın ayrıntısı kullanıcıya yazılmaz; sunucu kaydındaki
// karşılığını bulmak için yalnızca hata kodu (digest) gösterilir.
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <div className="max-w-xl">
      <h1 className="text-lg font-semibold text-slate-900">Bir şey ters gitti</h1>
      <p className="mt-1 text-sm text-slate-600">
        Sayfa yüklenirken beklenmeyen bir hata oluştu. Yaptığınız son işlem kaydedilmemiş olabilir; yeniden deneyin.
      </p>
      {digest ? <p className="mt-2 text-xs text-slate-500">Hata kodu: {digest}</p> : null}
      <div className="mt-4">
        <Button size="sm" onClick={() => retry()}>
          Yeniden dene
        </Button>
      </div>
    </div>
  );
}
