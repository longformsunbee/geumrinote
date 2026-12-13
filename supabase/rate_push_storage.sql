-- 금리공감 특판 상품안내장 파일 보관함 (rate_push.sql 다음에 실행). 여러 번 실행해도 된다.
-- 공개 버킷: 파일 이름이 추측할 수 없는 uuid 라 주소를 받은 사람만 연다. 올리기·지우기는 운영진만.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rate-special', 'rate-special', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rate_special_admin_insert on storage.objects;
create policy rate_special_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'rate-special' and public.is_admin());
drop policy if exists rate_special_admin_delete on storage.objects;
create policy rate_special_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'rate-special' and public.is_admin());
