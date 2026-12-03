import { ActionForm } from "@/components/ui/action-form";
import { Card, Empty } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { can, type CurrentUser } from "@/lib/auth/current-user";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { archiveFile, uploadFile } from "./actions";

function formatSize(bytes: number | null) {
  if (bytes === null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

// Bir kayda (müşteri ya da görev) bağlı dosyalar: liste, yükleme, kaldırma.
export async function FilesCard({ user, entityTable, entityId }: { user: CurrentUser; entityTable: "clients" | "tasks"; entityId: string }) {
  if (!can(user, "files.view")) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("files")
    .select("id, name, size_bytes, created_at, uploader:profiles!files_created_by_fkey(full_name, email)")
    .eq("entity_table", entityTable)
    .eq("entity_id", entityId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const files = data ?? [];
  const canManage = can(user, "files.manage");

  return (
    <Card title={`Dosyalar (${files.length})`}>
      {files.length === 0 ? <Empty>Dosya yok.</Empty> : null}
      <ul className="divide-y divide-slate-200 text-sm">
        {files.map((file) => (
          <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <a href={`/dosya/${file.id}`} target="_blank" rel="noreferrer" className="font-medium break-all text-slate-900 underline underline-offset-4">
                {file.name}
              </a>
              <span className="block text-xs text-slate-500">
                {[formatSize(file.size_bytes), formatDate(file.created_at), file.uploader?.full_name || file.uploader?.email].filter(Boolean).join(" · ")}
              </span>
            </span>
            {canManage ? (
              <ActionForm action={archiveFile}>
                <input type="hidden" name="id" value={file.id} />
                <SubmitButton variant="ghost" size="sm">
                  Kaldır
                </SubmitButton>
              </ActionForm>
            ) : null}
          </li>
        ))}
      </ul>
      {canManage ? (
        <ActionForm action={uploadFile} className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3">
          <input type="hidden" name="entity_table" value={entityTable} />
          <input type="hidden" name="entity_id" value={entityId} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`file-${entityId}`} className="text-sm font-medium text-slate-800">
              Dosya yükle (en çok 20 MB)
            </label>
            <input id={`file-${entityId}`} name="file" type="file" required className="text-sm text-slate-700 file:mr-3 file:h-8 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-2.5 file:text-sm" />
          </div>
          <SubmitButton variant="secondary" size="sm">
            Yükle
          </SubmitButton>
        </ActionForm>
      ) : null}
    </Card>
  );
}
