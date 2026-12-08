-- File storage: student photos and class recordings.
--
-- Both buckets are private. Every file lives under its center's folder, <center_id>/..., and
-- the same rules as the tables apply: members of that center can view, only the right roles can
-- upload or delete, and nothing can be added once the plan has expired.

insert into storage.buckets (id, name, public) values
  ('student-photos', 'student-photos', false),
  ('recordings', 'recordings', false)
on conflict (id) do nothing;

-- The center a file belongs to: the first folder of its path, or null if that isn't a center ID.
create function app.file_center(p_name text) returns uuid
language plpgsql immutable as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end $$;

create policy photos_read on storage.objects for select to authenticated
  using (bucket_id = 'student-photos' and app.is_member(app.file_center(name)));
create policy photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos' and app.can_write(app.file_center(name), app.money_roles()));
create policy photos_change on storage.objects for update to authenticated
  using (bucket_id = 'student-photos' and app.can_write(app.file_center(name), app.money_roles()))
  with check (bucket_id = 'student-photos' and app.can_write(app.file_center(name), app.money_roles()));
create policy photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos' and app.can_write(app.file_center(name), app.money_roles()));

create policy recordings_files_read on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and app.is_member(app.file_center(name)));
create policy recordings_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and app.can_write(app.file_center(name), app.teaching_roles()));
create policy recordings_files_change on storage.objects for update to authenticated
  using (bucket_id = 'recordings' and app.can_write(app.file_center(name), app.teaching_roles()))
  with check (bucket_id = 'recordings' and app.can_write(app.file_center(name), app.teaching_roles()));
create policy recordings_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and app.can_write(app.file_center(name), app.teaching_roles()));

revoke execute on function app.file_center(text) from public, anon;
grant execute on function app.file_center(text) to authenticated;
