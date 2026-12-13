-- 아파트공감 데이터베이스 (Supabase SQL Editor 에 통째로 붙여 넣고 Run)
-- 여러 번 실행해도 되도록 if not exists / or replace 를 썼다.
-- 값(분류·상태·글자 수·공감 기준)은 src/lib/rules.ts 와 같아야 한다.
--
-- 권한 원칙
--  * 읽기: 누구나 (숨김 글·댓글 제외). 내 공감 기록·신고·전문가 신청은 본인과 운영진만.
--  * 쓰기: 로그인한 사람만, 자기 이름으로만.
--  * 상태 변경·숨김·전문가 승인·신고 처리: 운영진(admin)만, 아래 admin_* 함수로만.
--  * 회원 역할(role)은 본인이 바꿀 수 없다.

-- ───────── 회원 ─────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 16),
  role text not null default 'member' check (role in ('member', 'expert', 'admin')),
  expert_field text,
  sido text,
  sigungu text check (sigungu is null or char_length(sigungu) <= 20),
  created_at timestamptz not null default now()
);

-- 가입하면 닉네임 '입주민1234' 로 프로필을 만든다(카카오 닉네임·이메일은 쓰지 않는다).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, '입주민' || lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
create or replace function public.is_expert() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('expert', 'admin'))
$$;

-- ───────── 설정 ─────────
create table if not exists public.settings (
  key text primary key,
  value int not null
);
insert into public.settings (key, value) values ('empathy_threshold', 30) on conflict (key) do nothing;

-- ───────── 이야기 ─────────
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category text not null check (category in ('worry', 'incident', 'story', 'request')),
  title text not null check (char_length(btrim(title)) between 4 and 80),
  body text not null check (char_length(btrim(body)) between 10 and 5000),
  apt_name text check (apt_name is null or char_length(apt_name) <= 40),
  sido text,
  sigungu text check (sigungu is null or char_length(sigungu) <= 20),
  status text not null default 'gathering' check (status in ('gathering', 'solving', 'solved')),
  resolution text check (resolution is null or char_length(resolution) <= 3000),
  hidden boolean not null default false,
  empathy_count int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  solved_at timestamptz
);
-- 해결 요약 칸(2026-12-13): 문제 / 해결 방법(resolution) / 걸린 기간 / 참고 규정. 운영진 함수(admin_set_status)로만 바꾼다.
alter table public.posts add column if not exists res_problem text check (res_problem is null or char_length(res_problem) <= 500);
alter table public.posts add column if not exists res_duration text check (res_duration is null or char_length(res_duration) <= 50);
alter table public.posts add column if not exists res_reference text check (res_reference is null or char_length(res_reference) <= 500);
create index if not exists posts_list_idx on public.posts (hidden, created_at desc);
create index if not exists posts_empathy_idx on public.posts (hidden, empathy_count desc);
create index if not exists posts_status_idx on public.posts (status, hidden);

-- ───────── 공감 (1인 1회) ─────────
create table if not exists public.empathies (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ───────── 댓글 ─────────
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null default 'opinion' check (kind in ('case', 'experience', 'opinion', 'expert')),
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

-- ───────── 전문가 신청 ─────────
create table if not exists public.expert_applications (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  field text not null check (char_length(field) between 2 and 40),
  career text not null check (char_length(btrim(career)) between 10 and 1000),
  qualification text not null check (char_length(btrim(qualification)) between 2 and 500),
  contact text not null check (char_length(btrim(contact)) between 5 and 100),
  agreed boolean not null check (agreed),
  status text not null default 'received' check (status in ('received', 'reviewing', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- ───────── 신고 ─────────
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'suggestion')),
  target_id bigint not null,
  reason text not null check (char_length(btrim(reason)) between 2 and 300),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
-- 예전에 만든 DB 에도 '함께 만들기' 신고를 받을 수 있게 조건을 바꾼다
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('post', 'comment', 'suggestion'));

-- ───────── 함께 만들기 (사이트에 바라는 점) ─────────
-- 누구나 보고 공감할 수 있고, 운영진이 단계(접수·검토 중·반영했어요·다음에 할게요)와 답변을 단다.
create table if not exists public.suggestions (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 4 and 80),
  body text not null check (char_length(btrim(body)) between 10 and 2000),
  status text not null default 'received' check (status in ('received', 'reviewing', 'done', 'later')),
  reply text check (reply is null or char_length(reply) <= 2000),
  replied_at timestamptz,
  hidden boolean not null default false,
  empathy_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists suggestions_list_idx on public.suggestions (hidden, empathy_count desc, created_at desc);

create table if not exists public.suggestion_empathies (
  suggestion_id bigint not null references public.suggestions (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, user_id)
);

-- ───────── 집계·자동 상태 (트리거) ─────────
create or replace function public.on_empathy_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid bigint; th int;
begin
  pid := coalesce(new.post_id, old.post_id);
  select value into th from settings where key = 'empathy_threshold';
  update posts p set
    empathy_count = (select count(*) from empathies e where e.post_id = pid),
    status = case when p.status = 'gathering'
                   and (select count(*) from empathies e where e.post_id = pid) >= coalesce(th, 30)
                  then 'solving' else p.status end
  where p.id = pid;
  return null;
end $$;
drop trigger if exists empathy_count_trg on public.empathies;
create trigger empathy_count_trg after insert or delete on public.empathies
  for each row execute function public.on_empathy_change();

create or replace function public.on_comment_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid bigint;
begin
  pid := coalesce(new.post_id, old.post_id);
  update posts set comment_count = (select count(*) from comments c where c.post_id = pid and not c.hidden) where id = pid;
  return null;
end $$;
drop trigger if exists comment_count_trg on public.comments;
create trigger comment_count_trg after insert or delete or update of hidden on public.comments
  for each row execute function public.on_comment_change();

create or replace function public.touch_post() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update of title, body, apt_name, sido, sigungu, category on public.posts
  for each row execute function public.touch_post();

-- 전문가 답변은 전문가·운영진만
create or replace function public.check_comment_kind() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'expert' and not public.is_expert() then
    raise exception '전문가 답변은 운영진 검증을 마친 전문가만 쓸 수 있어요.';
  end if;
  return new;
end $$;
drop trigger if exists comment_kind_trg on public.comments;
create trigger comment_kind_trg before insert or update of kind on public.comments
  for each row execute function public.check_comment_kind();

-- ───────── 욕설·비방 방지 ─────────
-- 목록은 src/lib/rules.ts 의 PROFANITY / PROFANITY_ALLOW 와 같아야 한다(tests 가 대조한다).
alter table public.profiles add column if not exists banned_until timestamptz;
insert into public.settings (key, value) values ('report_hide_threshold', 3) on conflict (key) do nothing;

-- 띄어쓰기는 남기고 숫자·기호를 지운다('시1발', '시.발' 도 잡는다)
create or replace function public.clean_text(s text) returns text
language sql immutable as $$
  select regexp_replace(lower(coalesce(s, '')), '[^가-힣ㄱ-ㅎㅏ-ㅣa-z[:space:]]', '', 'g')
$$;

create or replace function public.has_profanity(s text) returns boolean
language plpgsql immutable as $$
declare t text := public.clean_text(s); w text;
begin
  -- profanity_allow
  foreach w in array array['시발점', '시발역', '시발택시'] loop t := replace(t, w, ''); end loop;
  -- profanity_words
  foreach w in array array['씨발', '시발', '씨바', '씨빨', '씨팔', '시팔', 'ㅅㅂ', 'ㅆㅂ', 'ㅆㅃ', '썅', '쌍년', '쌍놈',
    '개새끼', '개새기', '개색기', '개색히', '개세끼', '새끼야', '병신', '븅신', '빙신', '등신',
    '좆', '존나', 'ㅈㄴ', '지랄', 'ㅈㄹ', '미친놈', '미친년', '미친새끼', '또라이', '엠창', '느금마', '니애미', '니미럴',
    '호로새끼', '후레자식', '개소리', '개같은', '찐따', '한남충', '김치녀', '맘충', '틀딱', '급식충', '창녀'] loop
    if position(w in t) > 0 then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.is_banned() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and banned_until > now())
$$;

-- 도배 방지: 한 사람이 짧은 시간(p_min 분)에 p_n 개, 하루에 p_day 개 넘게 올리지 못하게 한다.
-- 값은 src/lib/rules.ts 의 RATE_LIMITS 와 같아야 한다(tests 가 대조한다).
create or replace function public.rate_check(p_table text, p_n int, p_min int, p_day int, p_label text)
returns void language plpgsql security definer set search_path = public as $$
declare cnt int;
begin
  -- 같은 사람이 동시에 여러 번 보내도 한 번씩 차례로 센다
  perform pg_advisory_xact_lock(hashtext(p_table || auth.uid()::text));
  execute format('select count(*) from public.%I where author_id = $1 and created_at > now() - make_interval(mins => $2)', p_table)
    into cnt using auth.uid(), p_min;
  if cnt >= p_n then
    raise exception '조금 쉬었다가 올려 주세요. %분 동안 %은(는) %개까지 올릴 수 있어요.', p_min, p_label, p_n;
  end if;
  execute format('select count(*) from public.%I where author_id = $1 and created_at > now() - interval ''1 day''', p_table)
    into cnt using auth.uid();
  if cnt >= p_day then
    raise exception '오늘은 %을(를) 더 올릴 수 없어요. 하루에 %개까지 올릴 수 있어요.', p_label, p_day;
  end if;
end $$;

-- 글·댓글을 올리거나 고칠 때: 글쓰기 정지 회원, 도배, 같은 내용 반복, 욕설을 막는다
create or replace function public.check_content() returns trigger
language plpgsql security definer set search_path = public as $$
declare until timestamptz;
begin
  select banned_until into until from profiles where id = auth.uid();
  if until > now() then
    raise exception '운영 원칙 위반으로 % 까지 글쓰기가 멈춰 있어요.', to_char(until at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI');
  end if;
  if tg_op = 'INSERT' and not public.is_admin() then
    if tg_table_name = 'posts' then
      perform public.rate_check('posts', 3, 10, 10, '이야기');
      if exists (select 1 from posts where author_id = auth.uid() and created_at > now() - interval '1 day'
                 and (btrim(title) = btrim(new.title) or btrim(body) = btrim(new.body))) then
        raise exception '같은 제목이나 내용의 이야기를 오늘 이미 올렸어요.';
      end if;
    elsif tg_table_name = 'suggestions' then
      perform public.rate_check('suggestions', 3, 10, 5, '바라는 점');
      if exists (select 1 from suggestions where author_id = auth.uid() and created_at > now() - interval '1 day'
                 and (btrim(title) = btrim(new.title) or btrim(body) = btrim(new.body))) then
        raise exception '같은 내용의 바라는 점을 오늘 이미 올렸어요.';
      end if;
    else
      perform public.rate_check('comments', 10, 10, 100, '댓글');
      if exists (select 1 from comments where author_id = auth.uid() and post_id = new.post_id
                 and created_at > now() - interval '1 day' and btrim(body) = btrim(new.body)) then
        raise exception '같은 댓글을 이미 남겼어요.';
      end if;
    end if;
  end if;
  if tg_table_name = 'posts' then
    if public.has_profanity(new.title || ' ' || new.body || ' ' || coalesce(new.apt_name, '')) then
      raise exception '욕설이나 모욕적인 표현이 있어 올릴 수 없어요. 고쳐서 다시 올려 주세요.';
    end if;
  elsif tg_table_name = 'suggestions' then
    if public.has_profanity(new.title || ' ' || new.body) then
      raise exception '욕설이나 모욕적인 표현이 있어 올릴 수 없어요. 고쳐서 다시 올려 주세요.';
    end if;
  elsif public.has_profanity(new.body) then
    raise exception '욕설이나 모욕적인 표현이 있어 올릴 수 없어요. 고쳐서 다시 올려 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists posts_content_trg on public.posts;
create trigger posts_content_trg before insert or update of title, body, apt_name on public.posts
  for each row execute function public.check_content();
drop trigger if exists suggestions_content_trg on public.suggestions;
create trigger suggestions_content_trg before insert or update of title, body on public.suggestions
  for each row execute function public.check_content();
drop trigger if exists comments_content_trg on public.comments;
create trigger comments_content_trg before insert or update of body on public.comments
  for each row execute function public.check_content();

-- 별명에도 욕설 금지
create or replace function public.check_nickname() returns trigger
language plpgsql as $$
begin
  if public.has_profanity(new.nickname) then raise exception '별명에 쓸 수 없는 표현이 있어요.'; end if;
  return new;
end $$;
drop trigger if exists profiles_nickname_trg on public.profiles;
create trigger profiles_nickname_trg before update of nickname on public.profiles
  for each row execute function public.check_nickname();

-- 신고가 기준(기본 3명)만큼 쌓이면 운영진 확인 전까지 자동으로 숨긴다
create or replace function public.on_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare th int; n int;
begin
  select value into th from settings where key = 'report_hide_threshold';
  select count(*) into n from reports
    where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if n >= coalesce(th, 3) then
    if new.target_type = 'post' then update posts set hidden = true where id = new.target_id and not hidden;
    elsif new.target_type = 'suggestion' then update suggestions set hidden = true where id = new.target_id and not hidden;
    else update comments set hidden = true where id = new.target_id and not hidden; end if;
  end if;
  return null;
end $$;
drop trigger if exists reports_autohide_trg on public.reports;
create trigger reports_autohide_trg after insert on public.reports
  for each row execute function public.on_report();

-- 신고 남발 방지: 한 사람이 하루 20건까지(운영진 제외). rules.ts 의 REPORT_DAY_LIMIT 와 같다.
create or replace function public.check_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (select count(*) from reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception '오늘은 신고를 더 할 수 없어요. 급한 일이면 운영진에게 연락해 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists reports_limit_trg on public.reports;
create trigger reports_limit_trg before insert on public.reports
  for each row execute function public.check_report();

-- ───────── 행 수준 보안 (RLS) ─────────
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.posts enable row level security;
alter table public.empathies enable row level security;
alter table public.comments enable row level security;
alter table public.expert_applications enable row level security;
alter table public.reports enable row level security;
alter table public.suggestions enable row level security;
alter table public.suggestion_empathies enable row level security;

-- 표 전체 권한을 거두고 필요한 칸만 다시 준다(칸 단위 권한).
revoke all on public.profiles, public.settings, public.posts, public.empathies, public.comments,
  public.expert_applications, public.reports, public.suggestions, public.suggestion_empathies from anon, authenticated;

-- profiles: 닉네임·역할·전문 분야만 공개. 지역은 본인만(my_profile 함수).
grant select (id, nickname, role, expert_field) on public.profiles to anon, authenticated;
grant update (nickname, sido, sigungu) on public.profiles to authenticated;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on public.settings to anon, authenticated;
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select using (true);

-- posts
grant select on public.posts to anon, authenticated;
grant insert (category, title, body, apt_name, sido, sigungu) on public.posts to authenticated;
grant update (category, title, body, apt_name, sido, sigungu) on public.posts to authenticated;
grant delete on public.posts to authenticated;
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select
  using (not hidden or author_id = auth.uid() or public.is_admin());
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid() and not public.is_banned());
drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts for update to authenticated
  using (author_id = auth.uid() and status = 'gathering') with check (author_id = auth.uid());
drop policy if exists posts_delete_own on public.posts;
create policy posts_delete_own on public.posts for delete to authenticated
  using (author_id = auth.uid() and status = 'gathering');

-- empathies: 내 공감만 보이고, 내 이름으로만 누르고 취소
grant select, insert, delete on public.empathies to authenticated;
drop policy if exists empathies_read_own on public.empathies;
create policy empathies_read_own on public.empathies for select to authenticated using (user_id = auth.uid());
drop policy if exists empathies_insert_own on public.empathies;
create policy empathies_insert_own on public.empathies for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id and not p.hidden));
drop policy if exists empathies_delete_own on public.empathies;
create policy empathies_delete_own on public.empathies for delete to authenticated using (user_id = auth.uid());

-- comments
grant select on public.comments to anon, authenticated;
grant insert (post_id, kind, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select
  using (not hidden or author_id = auth.uid() or public.is_admin());
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and not public.is_banned() and exists (select 1 from public.posts p where p.id = post_id and not p.hidden));
drop policy if exists comments_delete_own on public.comments;
create policy comments_delete_own on public.comments for delete to authenticated using (author_id = auth.uid());

-- expert_applications: 본인·운영진만 보기, 본인만 신청
grant select on public.expert_applications to authenticated;
grant insert (field, career, qualification, contact, agreed) on public.expert_applications to authenticated;
drop policy if exists apps_read on public.expert_applications;
create policy apps_read on public.expert_applications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists apps_insert on public.expert_applications;
create policy apps_insert on public.expert_applications for insert to authenticated
  with check (user_id = auth.uid() and not exists (
    select 1 from public.expert_applications a where a.user_id = auth.uid() and a.status in ('received', 'reviewing')));

-- reports: 신고는 누구나(로그인), 보기는 운영진만
grant insert (target_type, target_id, reason) on public.reports to authenticated;
grant select on public.reports to authenticated;
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated using (public.is_admin());

-- suggestions: 누구나 읽기(숨김 제외), 로그인한 사람이 자기 이름으로 쓰기, 접수 단계일 때만 본인이 고치고 지우기
grant select on public.suggestions to anon, authenticated;
grant insert (title, body) on public.suggestions to authenticated;
grant update (title, body) on public.suggestions to authenticated;
grant delete on public.suggestions to authenticated;
drop policy if exists suggestions_read on public.suggestions;
create policy suggestions_read on public.suggestions for select
  using (not hidden or author_id = auth.uid() or public.is_admin());
drop policy if exists suggestions_insert on public.suggestions;
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check (author_id = auth.uid() and not public.is_banned());
drop policy if exists suggestions_update_own on public.suggestions;
create policy suggestions_update_own on public.suggestions for update to authenticated
  using (author_id = auth.uid() and status = 'received') with check (author_id = auth.uid());
drop policy if exists suggestions_delete_own on public.suggestions;
create policy suggestions_delete_own on public.suggestions for delete to authenticated
  using (author_id = auth.uid() and status = 'received');

-- suggestion_empathies: 내 공감만 보이고, 내 이름으로만 누르고 취소
grant select, insert, delete on public.suggestion_empathies to authenticated;
drop policy if exists sugg_emp_read_own on public.suggestion_empathies;
create policy sugg_emp_read_own on public.suggestion_empathies for select to authenticated using (user_id = auth.uid());
drop policy if exists sugg_emp_insert_own on public.suggestion_empathies;
create policy sugg_emp_insert_own on public.suggestion_empathies for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.suggestions s where s.id = suggestion_id and not s.hidden));
drop policy if exists sugg_emp_delete_own on public.suggestion_empathies;
create policy sugg_emp_delete_own on public.suggestion_empathies for delete to authenticated using (user_id = auth.uid());

-- 함께 만들기 공감 수 집계
create or replace function public.on_suggestion_empathy() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid bigint;
begin
  sid := coalesce(new.suggestion_id, old.suggestion_id);
  update suggestions set empathy_count = (select count(*) from suggestion_empathies e where e.suggestion_id = sid) where id = sid;
  return null;
end $$;
drop trigger if exists suggestion_empathy_trg on public.suggestion_empathies;
create trigger suggestion_empathy_trg after insert or delete on public.suggestion_empathies
  for each row execute function public.on_suggestion_empathy();

-- ───────── 본인 정보 ─────────
-- banned_until 을 더하면서 반환 모양이 바뀌어 한 번 지우고 다시 만든다
drop function if exists public.my_profile();
create function public.my_profile()
returns table (id uuid, nickname text, role text, expert_field text, sido text, sigungu text, banned_until timestamptz)
language sql stable security definer set search_path = public as $$
  select id, nickname, role, expert_field, sido, sigungu, banned_until from profiles where id = auth.uid()
$$;

-- 회원 탈퇴: 내 계정과 내가 쓴 글·댓글·공감·신청을 모두 지운다(되돌릴 수 없음). 운영진 계정은 막는다.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요해요.'; end if;
  if public.is_admin() then raise exception '운영진 계정은 탈퇴할 수 없어요. 다른 운영진을 먼저 지정해 주세요.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ───────── 운영진 함수 ─────────
drop function if exists public.admin_set_status(bigint, text, text);
create or replace function public.admin_set_status(p_post bigint, p_status text, p_resolution text,
  p_problem text default null, p_duration text default null, p_reference text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_status not in ('gathering', 'solving', 'solved') then raise exception '알 수 없는 단계예요.'; end if;
  if p_status = 'solved' and char_length(btrim(coalesce(p_resolution, ''))) < 10 then
    raise exception '해결 요약을 10자 이상 적어 주세요.';
  end if;
  update posts set status = p_status,
    resolution = nullif(btrim(coalesce(p_resolution, '')), ''),
    res_problem = nullif(btrim(coalesce(p_problem, '')), ''),
    res_duration = nullif(btrim(coalesce(p_duration, '')), ''),
    res_reference = nullif(btrim(coalesce(p_reference, '')), ''),
    solved_at = case when p_status = 'solved' then coalesce(solved_at, now()) else null end
  where id = p_post;
end $$;

create or replace function public.admin_set_hidden(p_type text, p_id bigint, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_type = 'post' then update posts set hidden = p_hidden where id = p_id;
  elsif p_type = 'comment' then update comments set hidden = p_hidden where id = p_id;
  elsif p_type = 'suggestion' then update suggestions set hidden = p_hidden where id = p_id;
  else raise exception '알 수 없는 대상이에요.'; end if;
end $$;

create or replace function public.admin_resolve_report(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  update reports set status = 'done' where id = p_id;
end $$;

create or replace function public.admin_review_expert(p_id bigint, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_status not in ('reviewing', 'approved', 'rejected') then raise exception '알 수 없는 처리예요.'; end if;
  update expert_applications set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''), reviewed_at = now()
    where id = p_id returning * into a;
  if a.id is null then raise exception '신청서를 찾을 수 없어요.'; end if;
  if p_status = 'approved' then
    update profiles set role = case when role = 'admin' then 'admin' else 'expert' end, expert_field = a.field where id = a.user_id;
  elsif p_status = 'rejected' then
    update profiles set role = 'member', expert_field = null where id = a.user_id and role = 'expert';
  end if;
end $$;

create or replace function public.admin_set_threshold(p_value int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_value < 1 or p_value > 10000 then raise exception '1~10000 사이로 정해 주세요.'; end if;
  update settings set value = p_value where key = 'empathy_threshold';
end $$;

-- 신고된 글·댓글의 글쓴이 글쓰기 정지(p_days 일). 0 이면 정지를 푼다. 운영진은 정지할 수 없다.
create or replace function public.admin_ban_author(p_type text, p_id bigint, p_days int)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid; until timestamptz;
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_days not in (0, 7, 30) then raise exception '정지 기간은 7일·30일 중에서 골라 주세요.'; end if;
  if p_type = 'post' then select author_id into uid from posts where id = p_id;
  elsif p_type = 'comment' then select author_id into uid from comments where id = p_id;
  elsif p_type = 'suggestion' then select author_id into uid from suggestions where id = p_id;
  else raise exception '알 수 없는 대상이에요.'; end if;
  if uid is null then raise exception '글쓴이를 찾을 수 없어요. 지워진 글일 수 있어요.'; end if;
  if exists (select 1 from profiles where id = uid and role = 'admin') then raise exception '운영진은 정지할 수 없어요.'; end if;
  update profiles set banned_until = case when p_days = 0 then null else now() + make_interval(days => p_days) end
    where id = uid returning banned_until into until;
  return until;
end $$;

-- 함께 만들기: 운영진이 단계와 답변을 단다
create or replace function public.admin_reply_suggestion(p_id bigint, p_status text, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if p_status not in ('received', 'reviewing', 'done', 'later') then raise exception '알 수 없는 단계예요.'; end if;
  if char_length(coalesce(p_reply, '')) > 2000 then raise exception '답변은 2000자까지 쓸 수 있어요.'; end if;
  update suggestions set status = p_status, reply = nullif(btrim(coalesce(p_reply, '')), ''),
    replied_at = case when nullif(btrim(coalesce(p_reply, '')), '') is null then null else now() end
  where id = p_id;
  if not found then raise exception '찾을 수 없는 글이에요.'; end if;
end $$;

-- 운영진 화면용: 신고 목록에 대상 글 제목·댓글 내용을 붙여 준다.
create or replace function public.admin_reports()
returns table (id bigint, target_type text, target_id bigint, reason text, status text, created_at timestamptz,
               post_id bigint, preview text, hidden boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  return query
  select r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at,
         coalesce(p.id, c.post_id), left(coalesce(p.title, c.body, s.title), 80), coalesce(p.hidden, c.hidden, s.hidden)
  from reports r
  left join posts p on r.target_type = 'post' and p.id = r.target_id
  left join comments c on r.target_type = 'comment' and c.id = r.target_id
  left join suggestions s on r.target_type = 'suggestion' and s.id = r.target_id
  order by (r.status = 'open') desc, r.created_at desc
  limit 200;
end $$;

-- 함수 실행 권한
revoke execute on function public.admin_set_status, public.admin_set_hidden, public.admin_resolve_report,
  public.admin_review_expert, public.admin_set_threshold, public.admin_reports, public.admin_ban_author, public.admin_reply_suggestion, public.my_profile, public.delete_my_account from public, anon;
grant execute on function public.admin_set_status, public.admin_set_hidden, public.admin_resolve_report,
  public.admin_review_expert, public.admin_set_threshold, public.admin_reports, public.admin_ban_author, public.admin_reply_suggestion, public.my_profile, public.delete_my_account to authenticated;
grant execute on function public.is_admin, public.is_expert, public.is_banned, public.has_profanity, public.clean_text to anon, authenticated;

-- ───────── 첫 운영진 지정 (대표님이 카카오로 한 번 로그인한 뒤, 아래 한 줄의 닉네임을 바꿔 실행) ─────────
-- update public.profiles set role = 'admin' where nickname = '입주민0000';

-- 도배 방지 함수는 트리거 안에서만 쓴다(직접 호출 막기)
revoke execute on function public.rate_check(text, int, int, int, text) from public, anon, authenticated;
