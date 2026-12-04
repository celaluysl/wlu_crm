"use client";

import { useActionState, useState } from "react";
import { createPortalLink } from "./actions";

// Bağlantı açma formu. Açılan bağlantı bir kez gösterilir; sayfa yenilenince bir daha görünmez.
export function CreatePortalLink({ clientId }: { clientId: string }) {
  const [state, action, pending] = useActionState(createPortalLink, undefined);
  const [copied, setCopied] = useState(false);
  const input = "h-10 rounded-md border border-slate-300 bg-white px-3 text-sm";
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="client_id" value={clientId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          Kime veriliyor
          <input name="label" placeholder="Ali Bey" className={input} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-800">
          Geçerlilik (gün)
          <input name="days" type="number" min={1} max={365} defaultValue={90} className={`${input} w-28`} />
        </label>
        <label className="flex h-10 items-center gap-2 text-sm text-slate-800">
          <input type="checkbox" name="show_finance" className="size-4" />
          Fatura ve ödeme durumunu da göster
        </label>
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {pending ? "Açılıyor…" : "Bağlantı aç"}
        </button>
      </div>
      {state?.error ? (
        <p role="alert" className="text-xs text-red-700">
          {state.error}
        </p>
      ) : null}
      {state?.link ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <p className="font-medium text-emerald-900">Bağlantı açıldı. Şimdi kopyalayın; bir daha gösterilmez.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded bg-white px-2 py-1 font-mono text-xs break-all text-slate-900">{state.link}</code>
            <button
              type="button"
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-700 hover:bg-slate-50"
              onClick={async () => {
                await navigator.clipboard.writeText(state.link ?? "");
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? "Kopyalandı" : "Kopyala"}
            </button>
          </div>
          <p className="mt-2 text-xs text-emerald-900">Bu bağlantıya sahip olan herkes sayfayı açabilir. Yalnızca ilgili kişiye gönderin.</p>
        </div>
      ) : null}
    </form>
  );
}
