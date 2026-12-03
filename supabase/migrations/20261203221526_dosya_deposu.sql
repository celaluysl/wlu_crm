-- Dosya deposu: dosyanın kendisi özel "files" kovasında durur, public.files hangi kayda bağlı olduğunu tutar.
--   * Kova özeldir; dosya yalnızca kısa süreli imzalı adresle indirilir.
--   * Depodaki nesneyi yalnızca public.files satırını görebilen kişi okuyabilir.
--   * Depodan silme ve üzerine yazma kuralı yoktur: dosya silinmez, kaydı arşivlenir.
--   * Göreve bağlı dosyayı yalnızca görevi görebilen kişi görür.

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 20971520);

create policy crm_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (select private.has_permission('files.manage')));

create policy crm_files_select on storage.objects for select to authenticated
  using (bucket_id = 'files' and exists (
    select 1 from public.files f
    where f.bucket = 'files' and f.path = objects.name and f.archived_at is null));

alter policy files_select on public.files
  using ((select private.has_permission('files.view'))
         and (required_permission is null or private.has_permission(required_permission))
         and (entity_table <> 'tasks' or private.can_view_task(entity_id)));

alter policy files_insert on public.files
  with check ((select private.has_permission('files.manage'))
         and (required_permission is null or private.has_permission(required_permission))
         and (entity_table <> 'tasks' or private.can_view_task(entity_id)));
