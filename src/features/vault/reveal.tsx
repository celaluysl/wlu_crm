"use client";

import { useActionState, useEffect, useState } from "react";
import { revealCredential } from "./actions";

const HIDE_AFTER_MS = 30_000;

// Şifreyi isteyince gösterir, 30 saniye sonra kendiliğinden gizler. Her gösterim kaydedilir.
export function RevealSecret({ id, clientId }: { id: string; clientId: string }) {
  const [state, action, pending] = useActionState(revealCredential, undefined);
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState<string | null>(null);
  const secret = state?.secret && state.secret !== hidden ? state.secret : null;

  useEffect(() => {
    if (!secret) return;
    const timer = setTimeout(() => setHidden(secret), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [secret]);

  const button = "h-8 rounded-md border border-slate-300 px-2.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50";
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="client_id" value={clientId} />
      {secret ? (
        <>
          <code className="rounded bg-slate-100 px-2 py-1 font-mono text-sm break-all text-slate-900">{secret}</code>
          <button
            type="button"
            className={button}
            onClick={async () => {
              await navigator.clipboard.writeText(secret);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? "Kopyalandı" : "Kopyala"}
          </button>
          <button type="button" className={button} onClick={() => setHidden(secret)}>
            Gizle
          </button>
        </>
      ) : (
        <>
          <span className="font-mono text-sm tracking-widest text-slate-400">••••••••</span>
          <button type="submit" className={button} disabled={pending}>
            {pending ? "Açılıyor…" : "Göster"}
          </button>
        </>
      )}
      {state?.error ? (
        <span role="alert" className="text-xs text-red-700">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
