-- 테스트 전용: Supabase 의 auth 스키마·역할을 흉내 낸다(실제 Supabase 에는 이미 있다. 운영 DB 에 실행하지 않는다).
-- auth.uid() 는 세션 설정 request.jwt.claim.sub 를 읽는다. 테스트가 사용자를 바꿀 때 이 값을 바꾼다.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
