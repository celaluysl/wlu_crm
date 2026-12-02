"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { createPasswordLink, inviteMember, type LinkState } from "./actions";

// Üretilen bağlantı hesaba erişim verir; yalnızca ilgili kişiye iletilmelidir.
function LinkResult({ state }: { state: LinkState }) {
  if (state?.error) return <Alert kind="error">{state.error}</Alert>;
  if (!state?.link) return null;
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-3">
      <p role="status" className="text-sm text-emerald-900">
        {state.label} Bağlantıyı kopyalayıp yalnızca bu kişiye gönderin; tek kullanımlıktır.
      </p>
      <input
        readOnly
        aria-label="Bağlantı"
        value={state.link}
        onFocus={(event) => event.currentTarget.select()}
        className="h-9 w-full rounded-md border border-emerald-300 bg-white px-2 font-mono text-xs text-slate-900"
      />
    </div>
  );
}

export function InviteForm({ roles }: { roles: { id: string; name: string }[] | null }) {
  const [state, action] = useActionState(inviteMember, undefined);
  return (
    <form action={action} className="mb-6 flex flex-col gap-3 rounded-lg border border-slate-200 p-4">
      <h2 className="text-sm font-semibold text-slate-900">Kişi davet et</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="full_name" label="Ad soyad" autoComplete="off" required />
        <Field id="email" label="E-posta" type="email" autoComplete="off" required />
        {roles ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="invite_role" className="text-sm font-medium text-slate-800">
              Rol
            </label>
            <select
              id="invite_role"
              name="role_id"
              defaultValue=""
              className="h-10 rounded-md border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="">Sonra verilecek</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      <div>
        <SubmitButton>Davet bağlantısı oluştur</SubmitButton>
      </div>
      <LinkResult state={state} />
    </form>
  );
}

export function PasswordLinkForm({ profileId }: { profileId: string }) {
  const [state, action] = useActionState(createPasswordLink, undefined);
  return (
    <form action={action} className="flex basis-full flex-col gap-2 lg:items-end">
      <input type="hidden" name="profile_id" value={profileId} />
      <SubmitButton variant="secondary" size="sm">
        Şifre bağlantısı oluştur
      </SubmitButton>
      <LinkResult state={state} />
    </form>
  );
}
