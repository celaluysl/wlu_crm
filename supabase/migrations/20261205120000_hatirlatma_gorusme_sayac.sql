-- Mobitek karşılaştırmasından gelenler (5 Aralık 2026):
-- müşteride seviye ve sektör, hizmette rapor günü, görüşme kaydı, hatırlatma, görev süre sayacı, yorumda bahsetme bildirimi.
-- Hiçbir satır silinmez.

-- 1. Müşteri: seviye ve sektör
alter table public.clients
  add column level text,
  add column sector text,
  add constraint clients_level check (level is null or level in ('A', 'B', 'C'));
grant insert (level, sector) on public.clients to authenticated;
grant update (level, sector) on public.clients to authenticated;

-- 2. Hizmet: rapor gerekir mi, ayın hangi günü
alter table public.client_services
  add column report_required boolean not null default false,
  add column report_day integer,
  add constraint client_services_report_day check (report_day is null or report_day between 1 and 28);
grant insert (report_required, report_day) on public.client_services to authenticated;
grant update (report_required, report_day) on public.client_services to authenticated;

-- 3. Görüşme kaydı: müşteriyle yapılan toplantı, arama, e-posta
create table public.client_interactions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  kind text not null default 'meeting' check (kind in ('meeting', 'call', 'email', 'other')),
  occurred_on date not null,
  profile_id uuid references public.profiles (id),
  summary text not null check (length(trim(summary)) > 0),
  next_step text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index client_interactions_client_idx on public.client_interactions (client_id, occurred_on desc);
create index client_interactions_profile_idx on public.client_interactions (profile_id);
create index client_interactions_created_by_idx on public.client_interactions (created_by);

-- 4. Hatırlatma: kişiye, belirli bir gün için. Müşteriye, hizmete ya da göreve bağlanabilir.
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  client_id uuid references public.clients (id),
  client_service_id uuid references public.client_services (id),
  task_id uuid references public.tasks (id),
  remind_on date not null,
  note text not null check (length(trim(note)) > 0),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  archived_at timestamptz
);
create index reminders_profile_idx on public.reminders (profile_id, remind_on) where done_at is null and archived_at is null;
create index reminders_client_idx on public.reminders (client_id);
create index reminders_service_idx on public.reminders (client_service_id);
create index reminders_task_idx on public.reminders (task_id);
create index reminders_created_by_idx on public.reminders (created_by);

-- 5. Görev süre sayacı: kişi başına aynı anda tek sayaç çalışır. Durunca süre kaydına yazılır.
create table public.task_timers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  task_id uuid not null references public.tasks (id),
  started_at timestamptz not null default now(),
  stopped_at timestamptz,
  time_entry_id uuid references public.time_entries (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index task_timers_running_key on public.task_timers (profile_id) where stopped_at is null;
create index task_timers_task_idx on public.task_timers (task_id);
create index task_timers_time_entry_idx on public.task_timers (time_entry_id);
create index task_timers_created_by_idx on public.task_timers (created_by);

do $$
declare
  t text;
begin
  foreach t in array array['client_interactions', 'reminders', 'task_timers'] loop
    execute format(
      'create trigger set_audit_fields before insert or update on public.%I
       for each row execute function private.set_audit_fields()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;
create trigger log_activity after insert or update or delete on public.client_interactions
  for each row execute function private.log_activity('');

grant insert (client_id, kind, occurred_on, profile_id, summary, next_step) on public.client_interactions to authenticated;
grant update (kind, occurred_on, profile_id, summary, next_step, archived_at) on public.client_interactions to authenticated;
grant insert (profile_id, client_id, client_service_id, task_id, remind_on, note) on public.reminders to authenticated;
grant update (remind_on, note, done_at, archived_at) on public.reminders to authenticated;
grant insert (profile_id, task_id) on public.task_timers to authenticated;
grant update (stopped_at, time_entry_id) on public.task_timers to authenticated;

-- Görüşme: müşteriyi gören görür ve ekler; yazan kişi ya da müşteri yöneten düzeltir.
create policy client_interactions_select on public.client_interactions for select to authenticated
  using ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy client_interactions_insert on public.client_interactions for insert to authenticated
  with check ((select private.has_permission('clients.view')) or private.is_client_member(client_id));
create policy client_interactions_update on public.client_interactions for update to authenticated
  using ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()))
  with check ((select private.has_permission('clients.manage')) or created_by = (select auth.uid()));

-- Hatırlatma: hatırlatılacak kişi ve kuran kişi görür, değiştirir. Herkes bir başkasına hatırlatma kurabilir.
create policy reminders_select on public.reminders for select to authenticated
  using ((select private.is_active_user())
         and (profile_id = (select auth.uid()) or created_by = (select auth.uid())));
create policy reminders_insert on public.reminders for insert to authenticated
  with check ((select private.is_active_user()));
create policy reminders_update on public.reminders for update to authenticated
  using ((select private.is_active_user())
         and (profile_id = (select auth.uid()) or created_by = (select auth.uid())))
  with check (profile_id = (select auth.uid()) or created_by = (select auth.uid()));

-- Sayaç: kişi yalnızca kendi sayacını görür, başlatır, durdurur.
create policy task_timers_select on public.task_timers for select to authenticated
  using ((select private.is_active_user()) and profile_id = (select auth.uid()));
create policy task_timers_insert on public.task_timers for insert to authenticated
  with check ((select private.is_active_user()) and profile_id = (select auth.uid()) and private.can_view_task(task_id));
create policy task_timers_update on public.task_timers for update to authenticated
  using ((select private.is_active_user()) and profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- Sayacı durdurur ve süreyi kaydeder. Çağıranın yetkisiyle çalışır; kurallar yukarıdaki gibidir.
-- Süre dakikaya yukarı yuvarlanır; bir kayıt en çok 24 saat olabilir.
create function public.stop_task_timer(p_timer_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_timer public.task_timers;
  v_minutes integer;
  v_entry uuid;
begin
  select * into v_timer from public.task_timers
  where id = p_timer_id and profile_id = (select auth.uid()) and stopped_at is null;
  if not found then
    raise exception 'Çalışan sayaç bulunamadı' using errcode = 'P0002';
  end if;
  v_minutes := least(1440, greatest(1, ceil(extract(epoch from (now() - v_timer.started_at)) / 60)::integer));
  insert into public.time_entries (profile_id, task_id, entry_date, minutes, notes)
  values (v_timer.profile_id, v_timer.task_id, (now() at time zone 'Europe/Istanbul')::date, v_minutes, 'Sayaçla ölçüldü')
  returning id into v_entry;
  update public.task_timers set stopped_at = now(), time_entry_id = v_entry where id = v_timer.id;
  return v_minutes;
end;
$$;

-- Yorumda adı geçen kişilere bildirim düşer. Yalnızca yorumu yazan çağırabilir; her yorum için en çok 20 kişi.
create function public.notify_mentions(p_comment_id uuid, p_profile_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comment public.task_comments;
  v_title text;
  v_author text;
  v_count integer;
begin
  select * into v_comment from public.task_comments
  where id = p_comment_id and created_by = (select auth.uid());
  if not found then
    raise exception 'Yorum bulunamadı' using errcode = 'P0002';
  end if;
  if coalesce(array_length(p_profile_ids, 1), 0) > 20 then
    raise exception 'Bir yorumda en çok 20 kişiden bahsedilebilir' using errcode = 'P0001';
  end if;
  select t.title into v_title from public.tasks t where t.id = v_comment.task_id;
  select coalesce(nullif(p.full_name, ''), p.email) into v_author from public.profiles p where p.id = (select auth.uid());
  insert into public.notifications (profile_id, title, body, link, entity_table, entity_id)
  select p.id, v_author || ' bir yorumda sizden bahsetti', v_title, '/gorevler/' || v_comment.task_id, 'tasks', v_comment.task_id
  from public.profiles p
  where p.id = any (p_profile_ids) and p.id <> (select auth.uid()) and p.is_active and p.archived_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.stop_task_timer(uuid), public.notify_mentions(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.stop_task_timer(uuid), public.notify_mentions(uuid, uuid[]) to authenticated;
