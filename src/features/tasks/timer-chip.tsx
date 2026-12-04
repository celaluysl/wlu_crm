"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { stopTimer } from "./actions";

function elapsed(startedAt: string, nowMs: number) {
  const seconds = Math.max(0, Math.floor((nowMs - Date.parse(startedAt)) / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// Geçen süreyi saniyede bir yeniler. İlk çizimde sunucuyla aynı çıktıyı vermek için boş başlar.
export function Elapsed({ startedAt }: { startedAt: string }) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{nowMs === null ? "··:··" : elapsed(startedAt, nowMs)}</span>;
}

// Menüde görünen çalışan sayaç: hangi görevde, ne kadardır; buradan da durdurulur.
export function TimerChip({ id, taskId, title, startedAt }: { id: string; taskId: string; title: string; startedAt: string }) {
  return (
    <div className="mx-2 mb-2 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900">
      <p className="flex items-center justify-between gap-2 font-semibold">
        <span>Sayaç çalışıyor</span>
        <Elapsed startedAt={startedAt} />
      </p>
      <Link href={`/gorevler/${taskId}`} className="mt-0.5 block truncate underline-offset-2 hover:underline">
        {title}
      </Link>
      <ActionForm action={stopTimer} className="mt-1.5">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="task_id" value={taskId} />
        <button type="submit" className="rounded bg-emerald-700 px-2 py-1 font-medium text-white hover:bg-emerald-800">
          Durdur ve kaydet
        </button>
      </ActionForm>
    </div>
  );
}
