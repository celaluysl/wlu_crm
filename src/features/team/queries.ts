import "server-only";
import { createClient } from "@/lib/supabase/server";

export type TeamMember = {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  roles: { assignmentId: string; roleId: string; name: string }[];
};

export async function listTeam(): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, is_active, profile_roles!profile_roles_profile_id_fkey(id, role_id, roles(name))",
    )
    .is("archived_at", null)
    .order("full_name");
  if (error) throw new Error(error.message);

  return data.map((p) => ({
    id: p.id,
    fullName: p.full_name,
    email: p.email,
    isActive: p.is_active,
    roles: p.profile_roles
      .map((pr) => ({ assignmentId: pr.id, roleId: pr.role_id, name: pr.roles?.name ?? "" }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr")),
  }));
}

export async function listRoles() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("roles")
    .select("id, name")
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}
