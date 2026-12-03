"use client";

import { useActionState, type ReactNode } from "react";

export type ActionState = { error?: string; success?: string } | undefined;

// Tek düğmeli küçük işlemler için: işlemi çalıştırır, dönen hatayı ya da sonucu altında gösterir.
export function ActionForm({
  action,
  children,
  className = "",
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error ? (
        <p role="alert" className="mt-1 basis-full text-xs text-red-700">
          {state.error}
        </p>
      ) : state?.success ? (
        <p role="status" className="mt-1 basis-full text-xs text-emerald-700">
          {state.success}
        </p>
      ) : null}
    </form>
  );
}
