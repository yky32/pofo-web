-- Team shot access: members can list/update/delete all shots in accessible projects.
-- Insert still requires owner_id = auth.uid() (uploader attribution).
-- Idempotent. Apply after features-teams.sql.

drop policy if exists "shots_project_access" on public.shots;
drop policy if exists "shots_select_project" on public.shots;
drop policy if exists "shots_insert_project" on public.shots;
drop policy if exists "shots_update_project" on public.shots;
drop policy if exists "shots_delete_project" on public.shots;

create policy "shots_select_project" on public.shots
  for select using (public.is_project_accessible(project_id));

create policy "shots_insert_project" on public.shots
  for insert with check (
    public.is_project_accessible(project_id)
    and owner_id = auth.uid()
  );

create policy "shots_update_project" on public.shots
  for update
  using (public.is_project_accessible(project_id))
  with check (public.is_project_accessible(project_id));

create policy "shots_delete_project" on public.shots
  for delete using (public.is_project_accessible(project_id));
