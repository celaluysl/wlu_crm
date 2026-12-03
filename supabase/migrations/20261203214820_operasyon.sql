-- Aşama 5: operasyon. Görev, görevli, yorum, kontrol listesi, etiket, tekrarlayan görev,
-- müşteri raporu takibi ve çalışılan süre.
-- Tasarım: docs/VERI-TASARIMI.md, bölüm 6.
--
--   * Görevi şu kişiler görür: tasks.view izni olan, görevi açan, görevli olan ve görevin
--     bağlı olduğu hizmetin ekibindeki kişi. Yorum, kontrol listesi ve etiket görevin kuralını izler.
--   * Tekrarlayan görev aynı ay için bir kez üretilir.
--   * Bir hizmetin bir ay için tek raporu olur.

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  color text not null default 'slate' check (color in ('slate', 'rose', 'amber', 'emerald', 'sky', 'violet')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index labels_name_key on public.labels (lower(name)) where archived_at is null;

-- Tekrarlayan görev şablonu: her ay bir görev üretir.
create table public.recurring_task_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  client_id uuid references public.clients (id),
  client_service_id uuid references public.client_services (id),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  day_of_month integer not null default 1 check (day_of_month between 1 and 28),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);

create table public.recurring_task_template_assignees (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.recurring_task_templates (id),
  profile_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (template_id, profile_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  client_id uuid references public.clients (id),
  client_service_id uuid references public.client_services (id),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done', 'cancelled')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  due_date date,
  completed_at timestamptz,
  recurring_template_id uuid references public.recurring_task_templates (id),
  period_month date check (period_month is null or extract(day from period_month) = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index tasks_recurring_period_key on public.tasks (recurring_template_id, period_month)
  where recurring_template_id is not null;
create index tasks_service_idx on public.tasks (client_service_id);
create index tasks_status_idx on public.tasks (status) where archived_at is null;

create table public.task_assignees (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id),
  profile_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (task_id, profile_id)
);
create index task_assignees_profile_idx on public.task_assignees (profile_id);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id),
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

create table public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id),
  title text not null check (length(trim(title)) > 0),
  is_done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index task_checklist_items_task_idx on public.task_checklist_items (task_id, position);

create table public.task_labels (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id),
  label_id uuid not null references public.labels (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (task_id, label_id)
);

-- Müşteri raporu takibi: hangi hizmetin hangi ayın raporu hangi durumda.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  client_service_id uuid not null references public.client_services (id),
  period_month date not null check (extract(day from period_month) = 1),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'sent')),
  sent_at date,
  link text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create unique index reports_service_period_key on public.reports (client_service_id, period_month)
  where archived_at is null;

-- Çalışılan süre. Kişi yalnızca kendi süresini yazar.
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  task_id uuid references public.tasks (id),
  client_service_id uuid references public.client_services (id),
  entry_date date not null,
  minutes integer not null check (minutes > 0 and minutes <= 1440),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz,
  constraint time_entries_has_target check (task_id is not null or client_service_id is not null)
);
create index time_entries_profile_idx on public.time_entries (profile_id, entry_date);
create index time_entries_task_idx on public.time_entries (task_id);

-- ---------------------------------------------------------------------------
-- 2. Yetki fonksiyonları
-- ---------------------------------------------------------------------------

-- Görevi görebilir mi: izin, görevi açan, görevli ya da hizmet ekibi.
create function private.can_view_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_user() and exists (
    select 1 from public.tasks t
    where t.id = p_task_id
      and (private.has_permission('tasks.view')
           or t.created_by = (select auth.uid())
           or (t.client_service_id is not null and private.is_service_member(t.client_service_id))
           or exists (select 1 from public.task_assignees a
                      where a.task_id = t.id and a.profile_id = (select auth.uid())))
  );
$$;

-- Görevi değiştirebilir mi: yönetme izni, görevi açan, görevli ya da hizmet ekibi.
create function private.can_edit_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_user() and exists (
    select 1 from public.tasks t
    where t.id = p_task_id
      and (private.has_permission('tasks.manage')
           or t.created_by = (select auth.uid())
           or (t.client_service_id is not null and private.is_service_member(t.client_service_id))
           or exists (select 1 from public.task_assignees a
                      where a.task_id = t.id and a.profile_id = (select auth.uid())))
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Tetikleyici fonksiyonları
-- ---------------------------------------------------------------------------

-- Görev: hizmet seçildiyse müşteri hizmetten alınır; bitiş zamanı durumdan çıkar.
create function private.prepare_task()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid;
begin
  if new.client_service_id is not null then
    select cs.client_id into v_client from public.client_services cs where cs.id = new.client_service_id;
    if v_client is null then
      raise exception 'Hizmet bulunamadı' using errcode = 'P0002';
    end if;
    new.client_id := v_client;
  end if;
  -- Görevi başka bir hizmete ya da müşteriye taşımak: yönetme izni ya da yeni hizmetin ekibinde olmak gerekir.
  if tg_op = 'UPDATE' and (select auth.uid()) is not null
     and (new.client_service_id, new.client_id) is distinct from (old.client_service_id, old.client_id)
     and not (private.has_permission('tasks.manage')
              or (new.client_service_id is not null and private.is_service_member(new.client_service_id))) then
    raise exception 'Görevi başka bir hizmete taşımak için izniniz yok' using errcode = '42501';
  end if;
  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status <> 'done' then
      new.completed_at := now();
    else
      new.completed_at := old.completed_at;
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

-- Tekrarlayan görev şablonu: hizmet seçildiyse müşteri hizmetten alınır.
create function private.prepare_task_template()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.client_service_id is not null then
    select cs.client_id into new.client_id from public.client_services cs where cs.id = new.client_service_id;
    if new.client_id is null then
      raise exception 'Hizmet bulunamadı' using errcode = 'P0002';
    end if;
  end if;
  return new;
end;
$$;

-- Görevli eklenince kişiye bildirim düşer (kendini ekleyen hariç).
create function private.notify_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if new.profile_id is distinct from (select auth.uid()) then
    select t.title into v_title from public.tasks t where t.id = new.task_id;
    insert into public.notifications (profile_id, title, body, link, entity_table, entity_id)
    values (new.profile_id, 'Size bir görev verildi', v_title, '/gorevler/' || new.task_id, 'tasks', new.task_id);
  end if;
  return null;
end;
$$;

-- Rapor: gönderildi işaretlenince tarih boşsa bugün yazılır; başka durumda tarih silinir.
create function private.prepare_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'sent' then
    new.sent_at := coalesce(new.sent_at, private.today());
  else
    new.sent_at := null;
  end if;
  return new;
end;
$$;

-- Süre kaydı: görev seçildiyse hizmet görevden alınır.
create function private.prepare_time_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.task_id is not null then
    select coalesce(t.client_service_id, new.client_service_id) into new.client_service_id
    from public.tasks t where t.id = new.task_id;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Sunucu fonksiyonu
-- ---------------------------------------------------------------------------

-- Ayın tekrarlayan görevlerini şablonlardan üretir. Tekrar çalıştırılabilir.
create function public.generate_recurring_tasks(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_month_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  v_created integer := 0;
  r record;
  v_task uuid;
begin
  if not private.has_permission('tasks.manage') then
    raise exception 'Görev üretmek için izniniz yok' using errcode = '42501';
  end if;
  for r in
    select tpl.*
    from public.recurring_task_templates tpl
    left join public.client_services cs on cs.id = tpl.client_service_id
    where tpl.archived_at is null
      and (tpl.client_service_id is null
           or (cs.archived_at is null and cs.start_date <= v_month_end and (cs.end_date is null or cs.end_date >= v_month)))
      and not exists (
        select 1 from public.tasks t where t.recurring_template_id = tpl.id and t.period_month = v_month)
  loop
    insert into public.tasks
      (title, description, client_id, client_service_id, priority, due_date, recurring_template_id, period_month)
    values
      (r.title, r.description, r.client_id, r.client_service_id, r.priority,
       v_month + (r.day_of_month - 1), r.id, v_month)
    returning id into v_task;
    insert into public.task_assignees (task_id, profile_id)
    select v_task, a.profile_id
    from public.recurring_task_template_assignees a
    join public.profiles p on p.id = a.profile_id
    where a.template_id = r.id and p.is_active and p.archived_at is null;
    v_created := v_created + 1;
  end loop;
  return jsonb_build_object('created', v_created);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. İzin anahtarları
-- ---------------------------------------------------------------------------

insert into public.permissions (key, section, description) values
  ('tasks.view', 'Operasyon', 'Bütün görevleri, raporları ve çalışılan süreleri görme'),
  ('tasks.manage', 'Operasyon', 'Bütün görevleri yönetme; etiket, tekrarlayan görev ve rapor kaydı açma');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in ('tasks.view', 'tasks.manage')
where r.key in ('partner', 'manager', 'operations');

-- ---------------------------------------------------------------------------
-- 6. Tetikleyiciler
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'labels', 'recurring_task_templates', 'recurring_task_template_assignees', 'tasks', 'task_assignees',
    'task_comments', 'task_checklist_items', 'task_labels', 'reports', 'time_entries'
  ] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
  end loop;
  foreach t in array array['tasks', 'recurring_task_templates', 'reports', 'time_entries'] loop
    execute format(
      'create trigger log_activity after insert or update or delete on public.%I
       for each row execute function private.log_activity(%L)', t, 'tasks.view');
  end loop;
end;
$$;

create trigger prepare_task before insert or update on public.tasks
  for each row execute function private.prepare_task();
create trigger prepare_task_template before insert or update on public.recurring_task_templates
  for each row execute function private.prepare_task_template();
create trigger notify_task_assignee after insert on public.task_assignees
  for each row execute function private.notify_task_assignee();
create trigger prepare_report before insert or update on public.reports
  for each row execute function private.prepare_report();
create trigger prepare_time_entry before insert or update on public.time_entries
  for each row execute function private.prepare_time_entry();

-- ---------------------------------------------------------------------------
-- 7. RLS kuralları
-- ---------------------------------------------------------------------------

alter table public.labels enable row level security;
alter table public.recurring_task_templates enable row level security;
alter table public.recurring_task_template_assignees enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.task_labels enable row level security;
alter table public.reports enable row level security;
alter table public.time_entries enable row level security;

-- Etiket: herkes görür, yönetme izni olan değiştirir.
create policy labels_select on public.labels for select to authenticated
  using ((select private.is_active_user()));
create policy labels_insert on public.labels for insert to authenticated
  with check ((select private.has_permission('tasks.manage')));
create policy labels_update on public.labels for update to authenticated
  using ((select private.has_permission('tasks.manage')))
  with check ((select private.has_permission('tasks.manage')));

-- Tekrarlayan görev şablonu
create policy recurring_task_templates_select on public.recurring_task_templates for select to authenticated
  using ((select private.has_permission('tasks.view')));
create policy recurring_task_templates_insert on public.recurring_task_templates for insert to authenticated
  with check ((select private.has_permission('tasks.manage')));
create policy recurring_task_templates_update on public.recurring_task_templates for update to authenticated
  using ((select private.has_permission('tasks.manage')))
  with check ((select private.has_permission('tasks.manage')));

create policy recurring_task_template_assignees_select on public.recurring_task_template_assignees for select to authenticated
  using ((select private.has_permission('tasks.view')));
create policy recurring_task_template_assignees_insert on public.recurring_task_template_assignees for insert to authenticated
  with check ((select private.has_permission('tasks.manage')));
create policy recurring_task_template_assignees_delete on public.recurring_task_template_assignees for delete to authenticated
  using ((select private.has_permission('tasks.manage')));

-- Görev. Ekleme: yönetme izni olan her görevi, hizmet ekibi kendi hizmetinin görevini,
-- herkes hiçbir müşteriye bağlı olmayan kendi görevini açabilir.
create policy tasks_select on public.tasks for select to authenticated
  using ((select private.is_active_user()) and (
    (select private.has_permission('tasks.view'))
    or created_by = (select auth.uid())
    or (client_service_id is not null and private.is_service_member(client_service_id))
    or private.can_view_task(id)));
create policy tasks_insert on public.tasks for insert to authenticated
  with check ((select private.is_active_user()) and (
    (select private.has_permission('tasks.manage'))
    or (client_service_id is not null and private.is_service_member(client_service_id))
    or (client_service_id is null and client_id is null)));
create policy tasks_update on public.tasks for update to authenticated
  using (private.can_edit_task(id))
  with check ((select private.is_active_user()) and (
    (select private.has_permission('tasks.manage'))
    or (client_service_id is not null and private.is_service_member(client_service_id))
    or (client_service_id is null and client_id is null)
    or private.can_edit_task(id)));

-- Görevin parçaları görevin kuralını izler.
create policy task_assignees_select on public.task_assignees for select to authenticated
  using (private.can_view_task(task_id));
create policy task_assignees_insert on public.task_assignees for insert to authenticated
  with check (private.can_edit_task(task_id));
create policy task_assignees_delete on public.task_assignees for delete to authenticated
  using (private.can_edit_task(task_id));

create policy task_comments_select on public.task_comments for select to authenticated
  using (private.can_view_task(task_id));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (private.can_view_task(task_id));

create policy task_checklist_items_select on public.task_checklist_items for select to authenticated
  using (private.can_view_task(task_id));
create policy task_checklist_items_insert on public.task_checklist_items for insert to authenticated
  with check (private.can_edit_task(task_id));
create policy task_checklist_items_update on public.task_checklist_items for update to authenticated
  using (private.can_edit_task(task_id))
  with check (private.can_edit_task(task_id));
create policy task_checklist_items_delete on public.task_checklist_items for delete to authenticated
  using (private.can_edit_task(task_id));

create policy task_labels_select on public.task_labels for select to authenticated
  using (private.can_view_task(task_id));
create policy task_labels_insert on public.task_labels for insert to authenticated
  with check (private.can_edit_task(task_id));
create policy task_labels_delete on public.task_labels for delete to authenticated
  using (private.can_edit_task(task_id));

-- Rapor: izin ya da hizmet ekibi.
create policy reports_select on public.reports for select to authenticated
  using ((select private.has_permission('tasks.view')) or private.is_service_member(client_service_id));
create policy reports_insert on public.reports for insert to authenticated
  with check ((select private.has_permission('tasks.manage')) or private.is_service_member(client_service_id));
create policy reports_update on public.reports for update to authenticated
  using ((select private.has_permission('tasks.manage')) or private.is_service_member(client_service_id))
  with check ((select private.has_permission('tasks.manage')) or private.is_service_member(client_service_id));

-- Süre: kişi kendi kaydını görür ve yazar; tasks.view izni olan hepsini görür.
create policy time_entries_select on public.time_entries for select to authenticated
  using ((select private.is_active_user())
         and (profile_id = (select auth.uid()) or (select private.has_permission('tasks.view'))));
create policy time_entries_insert on public.time_entries for insert to authenticated
  with check ((select private.is_active_user()) and profile_id = (select auth.uid())
              and (task_id is null or private.can_view_task(task_id))
              and (task_id is not null or (select private.has_permission('tasks.view'))
                   or private.is_service_member(client_service_id)));
create policy time_entries_update on public.time_entries for update to authenticated
  using ((select private.is_active_user()) and profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. İzinler
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon;
revoke all on function public.generate_recurring_tasks(date) from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_active_user() to authenticated;
grant execute on function private.has_permission(text) to authenticated;
grant execute on function private.is_service_member(uuid) to authenticated;
grant execute on function private.is_client_member(uuid) to authenticated;
grant execute on function private.account_balance(uuid) to authenticated;
grant execute on function private.can_view_task(uuid) to authenticated;
grant execute on function private.can_edit_task(uuid) to authenticated;
grant execute on function public.generate_recurring_tasks(date) to authenticated;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('labels', 'name, color', 'name, color, archived_at', false),
      ('recurring_task_templates', 'title, description, client_id, client_service_id, priority, day_of_month',
                                   'title, description, client_id, client_service_id, priority, day_of_month, archived_at', false),
      ('recurring_task_template_assignees', 'template_id, profile_id', null, true),
      ('tasks', 'title, description, client_id, client_service_id, status, priority, due_date',
                'title, description, client_id, client_service_id, status, priority, due_date, archived_at', false),
      ('task_assignees', 'task_id, profile_id', null, true),
      ('task_comments', 'task_id, body', null, false),
      ('task_checklist_items', 'task_id, title, position', 'title, is_done, position', true),
      ('task_labels', 'task_id, label_id', null, true),
      ('reports', 'client_service_id, period_month, status, sent_at, link, notes', 'status, sent_at, link, notes, archived_at', false),
      ('time_entries', 'profile_id, task_id, client_service_id, entry_date, minutes, notes', 'entry_date, minutes, notes, archived_at', false)
    ) as g (tbl, ins, upd, del)
  loop
    execute format('revoke all on public.%I from authenticated', r.tbl);
    execute format('grant select on public.%I to authenticated', r.tbl);
    execute format('grant insert (%s) on public.%I to authenticated', r.ins, r.tbl);
    if r.upd is not null then
      execute format('grant update (%s) on public.%I to authenticated', r.upd, r.tbl);
    end if;
    if r.del then
      execute format('grant delete on public.%I to authenticated', r.tbl);
    end if;
  end loop;
end;
$$;
