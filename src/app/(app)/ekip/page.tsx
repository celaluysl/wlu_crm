import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignRole, changeEmail, removeRole, setActive } from "@/features/team/actions";
import { InviteForm, PasswordLinkForm } from "@/features/team/link-forms";
import { listRoles, listTeam } from "@/features/team/queries";
import { can, requireUser } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Ekip" };

export default async function TeamPage() {
  const user = await requireUser();
  const [team, roles] = await Promise.all([listTeam(), listRoles()]);
  const canManageRoles = can(user, "roles.manage");
  const canManageTeam = can(user, "team.manage");
  const canResetPassword = can(user, "users.reset_password");

  return (
    <>
      <PageHeader title="Ekip" description={`${team.length} kişi`} />
      {canManageTeam ? <InviteForm roles={canManageRoles ? roles : null} /> : null}
      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
        {team.map((member) => {
          const isSelf = member.id === user.id;
          const available = roles.filter((role) => !member.roles.some((r) => r.roleId === role.id));
          return (
            <li key={member.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                  <span className="truncate">{member.fullName || "(adsız)"}</span>
                  {isSelf ? <span className="text-xs font-normal text-slate-500">(sen)</span> : null}
                  {!member.isActive ? (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-normal text-slate-700">Kapalı</span>
                  ) : null}
                </p>
                <p className="truncate text-sm text-slate-500">{member.email}</p>
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Roller">
                  {member.roles.length === 0 ? <li className="text-xs text-slate-500">Rol yok</li> : null}
                  {member.roles.map((role) => (
                    <li key={role.assignmentId}>
                      {canManageRoles && !isSelf ? (
                        <ActionForm action={removeRole} className="flex flex-wrap items-center">
                          <input type="hidden" name="assignment_id" value={role.assignmentId} />
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 py-0.5 pr-1 pl-2.5 text-xs">
                            {role.name}
                            <button
                              type="submit"
                              aria-label={`${role.name} rolünü ${member.fullName || member.email} kişisinden al`}
                              className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                            >
                              ×
                            </button>
                          </span>
                        </ActionForm>
                      ) : (
                        <span className="inline-flex rounded-full border border-slate-300 px-2.5 py-0.5 text-xs">
                          {role.name}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {!isSelf && (canManageRoles || canManageTeam || canResetPassword) ? (
                <div className="flex flex-wrap items-start gap-2 lg:max-w-md lg:justify-end">
                  {canManageRoles && available.length > 0 ? (
                    <ActionForm action={assignRole} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="profile_id" value={member.id} />
                      <select
                        name="role_id"
                        aria-label={`${member.fullName || member.email} için rol`}
                        defaultValue=""
                        required
                        className="h-8 rounded-md border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="" disabled>
                          Rol seç
                        </option>
                        {available.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                      <SubmitButton variant="secondary" size="sm">
                        Rol ver
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                  {canManageTeam ? (
                    <ActionForm action={setActive} className="flex flex-wrap items-center">
                      <input type="hidden" name="profile_id" value={member.id} />
                      <input type="hidden" name="active" value={member.isActive ? "false" : "true"} />
                      <SubmitButton variant={member.isActive ? "danger" : "secondary"} size="sm">
                        {member.isActive ? "Hesabı kapat" : "Hesabı aç"}
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                  {canManageTeam ? (
                    <ActionForm action={changeEmail} className="flex basis-full flex-wrap items-center gap-2 lg:justify-end">
                      <input type="hidden" name="profile_id" value={member.id} />
                      <input
                        name="email"
                        type="email"
                        required
                        placeholder="Yeni e-posta"
                        aria-label={`${member.fullName || member.email} için yeni e-posta`}
                        className="h-8 w-56 rounded-md border border-slate-300 bg-white px-2 text-sm"
                      />
                      <SubmitButton variant="secondary" size="sm">
                        E-postayı değiştir
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                  {canResetPassword ? <PasswordLinkForm profileId={member.id} /> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
