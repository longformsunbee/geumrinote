-- 금리공감 '금리 꿀팁' 데이터베이스 (2026-12-13, 설계안 docs/TIPS_COMMUNITY_PLAN.md 1단계)
--
-- 아파트공감과 같은 Supabase 프로젝트에 붙여 넣고 Run 한다.
--  * 먼저 아파트공감 supabase/schema.sql 이 실행돼 있어야 한다.
--    그 파일의 profiles, settings, is_admin, is_banned, has_profanity, rate_check 를 그대로 쓴다.
--  * 금리공감 전용 표는 이름 앞에 rate_ 를 붙인다. 아파트공감 표는 건드리지 않는다.
--  * 여러 번 실행해도 되도록 if not exists / or replace 를 썼다.
--  * 값·검사식은 src/lib/tips.ts 와 같아야 한다(tests/tips.test.ts 가 대조한다).
--
-- 권한 원칙 (화면이 아니라 DB 가 막는다)
--  * 읽기: 누구나 '공개(published)' 글만. 작성자는 자기 글, 운영진은 모든 글.
--  * 쓰기: 로그인한 사람이 자기 이름으로만. 검수 대기·수정 요청일 때만 본인이 고친다.
--    지우기는 숨김(신고·운영 원칙) 글만 빼고 본인이 언제든 (2026-12-13 대표님 결정: 개인정보 삭제 요구를 바로 처리).
--  * 승인·반려·수정 요청·숨김·요약: 운영진(admin)만, admin_review_tip 함수로만.

-- ───────── 꿀팁 글 ─────────
create table if not exists public.rate_tips (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('refi', 'policy_use', 'got_rate', 'deposit_switch', 'limit_reject')),
  product text not null check (product in ('mortgage', 'jeonse', 'policy', 'deposit', 'etc_secured')),
  base_month date not null check (base_month = date_trunc('month', base_month)::date and base_month >= date '2015-01-01'),
  tags text[] not null check (
    cardinality(tags) between 1 and 3
    and tags <@ array['newlywed', 'first_home', 'refi', 'policy', 'one_home', 'multi_child', 'biz', 'jeonse', 'balance']::text[]),
  title text not null check (char_length(btrim(title)) between 4 and 60),
  one_liner text not null check (char_length(btrim(one_liner)) between 10 and 80),
  body text not null check (char_length(btrim(body)) between 50 and 3000),
  institution text check (institution is null or char_length(btrim(institution)) between 2 and 30),
  rate_got numeric(4, 2) check (rate_got is null or rate_got between 0.5 and 20),
  rate_before numeric(4, 2) check (rate_before is null or rate_before between 0.5 and 20),
  confirmed boolean not null check (confirmed),
  status text not null default 'pending' check (status in ('pending', 'revise', 'published', 'rejected', 'hidden')),
  review_note text check (review_note is null or char_length(review_note) <= 200),
  summary text check (summary is null or char_length(summary) <= 300),
  is_operator boolean not null default false,
  empathy_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  reviewed_at timestamptz
);
create index if not exists rate_tips_pub_idx on public.rate_tips (status, published_at desc);
create index if not exists rate_tips_product_idx on public.rate_tips (product, status);
create index if not exists rate_tips_author_idx on public.rate_tips (author_id, created_at desc);

-- ───────── 공감 (1인 1회, 공개 글에만) ─────────
create table if not exists public.rate_tip_empathies (
  tip_id bigint not null references public.rate_tips (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tip_id, user_id)
);

-- ───────── 신고 ─────────
create table if not exists public.rate_tip_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tip_id bigint not null references public.rate_tips (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 2 and 300),
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  unique (reporter_id, tip_id)
);

-- ───────── 자동 검사 (전화번호·링크·메신저·홍보 표현·금지어) ─────────
-- 첫 번째로 걸린 규칙 이름을 돌려준다. 걸린 게 없으면 null.
-- tip_rules 목록은 src/lib/tips.ts 의 TIP_BLOCK_RULES 와 같은 순서·같은 식이어야 한다.
create or replace function public.rate_tip_block_reason(s text) returns text
language plpgsql immutable as $$
declare
  t text := replace(lower(coalesce(s, '')), '채권최고액', '');
  d text := regexp_replace(lower(coalesce(s, '')), '[\s.\-]', '', 'g');
  r text[];
begin
  -- tip_rules:start
  foreach r slice 1 in array array[
    ['전화번호', 'digits', '01[016789][0-9]{7,8}'],
    ['전화번호', 'text', '(^|[^0-9])0[2-6][0-9]?[ .\-][0-9]{3,4}[ .\-][0-9]{4}([^0-9]|$)'],
    ['전화번호', 'text', '(^|[^0-9])1[5-9][0-9]{2}-[0-9]{4}([^0-9]|$)'],
    ['링크·주소', 'text', 'https?://'],
    ['링크·주소', 'text', 'www\.'],
    ['링크·주소', 'text', '[a-z0-9]\.(com|net|org|kr|me|io|ly|shop|xyz|link|site)([^a-z]|$)'],
    ['메신저 아이디·오픈채팅', 'text', 'open\.kakao'],
    ['메신저 아이디·오픈채팅', 'text', '오픈\s*(채팅|톡)'],
    ['메신저 아이디·오픈채팅', 'text', '(카톡|카카오톡|라인|텔레그램)\s*(아이디|id)'],
    ['메신저 아이디·오픈채팅', 'text', '텔레그램'],
    ['홍보·연락 유도 표현', 'text', '연락\s*(주세요|주시면|바랍니다)'],
    ['홍보·연락 유도 표현', 'text', '문의\s*(주세요|주시면|는|환영)'],
    ['홍보·연락 유도 표현', 'text', '상담\s*(해\s*드려요|해\s*드립니다|해\s*드릴게요|가능합니다|문의)'],
    ['홍보·연락 유도 표현', 'text', '쪽지\s*주세요'],
    ['홍보·연락 유도 표현', 'text', '(^|[^a-z])dm([^a-z]|$)'],
    ['홍보·연락 유도 표현', 'text', '디엠'],
    ['홍보·연락 유도 표현', 'text', '프로필\s*(참고|확인)'],
    ['홍보·연락 유도 표현', 'text', '모집인\s*입니다'],
    ['홍보·연락 유도 표현', 'text', '수수료\s*없이'],
    ['금지어(최저)', 'text', '최저'],
    ['금지어(최고)', 'text', '최고'],
    ['금지어(최다)', 'text', '최다'],
    ['금지어(무조건)', 'text', '무조건'],
    ['금지어(보장)', 'text', '보장'],
    ['금지어(No.1)', 'text', 'no\.?\s?1|넘버원'],
    ['금지어(100%)', 'text', '100\s?%']
  ] loop
    if (case when r[2] = 'digits' then d else t end) ~ r[3] then return r[1]; end if;
  end loop;
  -- tip_rules:end
  return null;
end $$;

-- 글을 올리거나 고칠 때: 글쓰기 정지, 도배, 같은 글 반복, 미래 기준 월, 자동 검사, 욕설을 막는다.
create or replace function public.check_rate_tip() returns trigger
language plpgsql security definer set search_path = public as $$
declare until timestamptz; why text; admin boolean := public.is_admin();
begin
  select banned_until into until from profiles where id = auth.uid();
  if until > now() then
    raise exception '운영 원칙 위반으로 % 까지 글쓰기가 멈춰 있어요.', to_char(until at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI');
  end if;
  if tg_op = 'INSERT' then
    new.is_operator := admin;   -- 운영진이 쓴 글에는 '운영자' 표시가 붙는다(본인이 고를 수 없음)
    if not admin then
      perform public.rate_check('rate_tips', 2, 10, 5, '꿀팁');
      if exists (select 1 from rate_tips where author_id = auth.uid() and created_at > now() - interval '1 day'
                 and (btrim(title) = btrim(new.title) or btrim(body) = btrim(new.body))) then
        raise exception '같은 제목이나 내용의 꿀팁을 오늘 이미 올렸어요.';
      end if;
    end if;
  elsif not admin and old.status = 'revise' then
    new.status := 'pending';    -- 수정 요청 받은 글을 고치면 다시 검수 대기로
  end if;
  if new.base_month > date_trunc('month', now() at time zone 'Asia/Seoul')::date then
    raise exception '기준 월은 이번 달까지만 고를 수 있어요.';
  end if;
  why := public.rate_tip_block_reason(new.title || ' ' || new.one_liner || ' ' || new.body || ' ' || coalesce(new.institution, ''));
  if why is not null then
    raise exception '올릴 수 없는 내용이 있어요: %. 고쳐서 다시 올려 주세요.', why;
  end if;
  if public.has_profanity(new.title || ' ' || new.one_liner || ' ' || new.body || ' ' || coalesce(new.institution, '')) then
    raise exception '욕설이나 모욕적인 표현이 있어 올릴 수 없어요. 고쳐서 다시 올려 주세요.';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rate_tips_check_trg on public.rate_tips;
create trigger rate_tips_check_trg before insert or update of kind, product, base_month, tags, title, one_liner, body, institution, rate_got, rate_before
  on public.rate_tips for each row execute function public.check_rate_tip();

-- 공감 수 집계
create or replace function public.on_rate_tip_empathy() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid bigint;
begin
  tid := coalesce(new.tip_id, old.tip_id);
  update rate_tips set empathy_count = (select count(*) from rate_tip_empathies e where e.tip_id = tid) where id = tid;
  return null;
end $$;
drop trigger if exists rate_tip_empathy_trg on public.rate_tip_empathies;
create trigger rate_tip_empathy_trg after insert or delete on public.rate_tip_empathies
  for each row execute function public.on_rate_tip_empathy();

-- 신고 남발 방지(하루 20건, 운영진 제외). 신고가 기준(아파트공감 settings 의 report_hide_threshold, 기본 3)만큼 쌓이면 자동 숨김.
create or replace function public.check_rate_tip_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (select count(*) from rate_tip_reports where reporter_id = auth.uid()
                                and created_at > now() - interval '1 day') >= 20 then
    raise exception '오늘은 신고를 더 할 수 없어요. 급한 일이면 운영진에게 연락해 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists rate_tip_reports_limit_trg on public.rate_tip_reports;
create trigger rate_tip_reports_limit_trg before insert on public.rate_tip_reports
  for each row execute function public.check_rate_tip_report();

create or replace function public.on_rate_tip_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare th int; n int;
begin
  select value into th from settings where key = 'report_hide_threshold';
  select count(*) into n from rate_tip_reports where tip_id = new.tip_id and status = 'open';
  if n >= coalesce(th, 3) then
    update rate_tips set status = 'hidden', reviewed_at = now() where id = new.tip_id and status = 'published';
  end if;
  return null;
end $$;
drop trigger if exists rate_tip_reports_autohide_trg on public.rate_tip_reports;
create trigger rate_tip_reports_autohide_trg after insert on public.rate_tip_reports
  for each row execute function public.on_rate_tip_report();

-- ───────── 행 수준 보안 (RLS) ─────────
alter table public.rate_tips enable row level security;
alter table public.rate_tip_empathies enable row level security;
alter table public.rate_tip_reports enable row level security;

revoke all on public.rate_tips, public.rate_tip_empathies, public.rate_tip_reports from anon, authenticated;

-- rate_tips: 공개 글은 누구나, 자기 글은 본인, 모든 글은 운영진
grant select on public.rate_tips to anon, authenticated;
grant insert (kind, product, base_month, tags, title, one_liner, body, institution, rate_got, rate_before, confirmed)
  on public.rate_tips to authenticated;
grant update (kind, product, base_month, tags, title, one_liner, body, institution, rate_got, rate_before)
  on public.rate_tips to authenticated;
grant delete on public.rate_tips to authenticated;
drop policy if exists rate_tips_read on public.rate_tips;
create policy rate_tips_read on public.rate_tips for select
  using (status = 'published' or author_id = auth.uid() or public.is_admin());
drop policy if exists rate_tips_insert on public.rate_tips;
create policy rate_tips_insert on public.rate_tips for insert to authenticated
  with check (author_id = auth.uid() and not public.is_banned());
drop policy if exists rate_tips_update_own on public.rate_tips;
create policy rate_tips_update_own on public.rate_tips for update to authenticated
  using (author_id = auth.uid() and status in ('pending', 'revise')) with check (author_id = auth.uid());
drop policy if exists rate_tips_delete_own on public.rate_tips;
create policy rate_tips_delete_own on public.rate_tips for delete to authenticated
  using (author_id = auth.uid() and status in ('pending', 'revise', 'rejected', 'published'));

-- rate_tip_empathies: 내 공감만 보이고, 공개 글에만 내 이름으로 누르고 취소
grant select, insert, delete on public.rate_tip_empathies to authenticated;
drop policy if exists rate_tip_emp_read_own on public.rate_tip_empathies;
create policy rate_tip_emp_read_own on public.rate_tip_empathies for select to authenticated using (user_id = auth.uid());
drop policy if exists rate_tip_emp_insert_own on public.rate_tip_empathies;
create policy rate_tip_emp_insert_own on public.rate_tip_empathies for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.rate_tips t where t.id = tip_id and t.status = 'published'));
drop policy if exists rate_tip_emp_delete_own on public.rate_tip_empathies;
create policy rate_tip_emp_delete_own on public.rate_tip_empathies for delete to authenticated using (user_id = auth.uid());

-- rate_tip_reports: 신고는 로그인한 사람이 공개 글에, 보기는 운영진만
grant insert (tip_id, reason) on public.rate_tip_reports to authenticated;
grant select on public.rate_tip_reports to authenticated;
drop policy if exists rate_tip_reports_insert on public.rate_tip_reports;
create policy rate_tip_reports_insert on public.rate_tip_reports for insert to authenticated
  with check (reporter_id = auth.uid() and exists (select 1 from public.rate_tips t where t.id = tip_id and t.status = 'published'));
drop policy if exists rate_tip_reports_read on public.rate_tip_reports;
create policy rate_tip_reports_read on public.rate_tip_reports for select to authenticated using (public.is_admin());

-- ───────── 운영진 함수 ─────────
-- p_action: publish 승인 / reject 반려 / revise 수정 요청 / hide 숨김 / unhide 다시 공개
-- p_note: 반려·수정 요청 사유(필수, 200자까지). p_summary: 승인할 때 핵심 3줄 요약(선택, 300자까지).
create or replace function public.admin_review_tip(p_id bigint, p_action text, p_note text default null, p_summary text default null)
returns void language plpgsql security definer set search_path = public as $$
declare note text := nullif(btrim(coalesce(p_note, '')), ''); summ text := nullif(btrim(coalesce(p_summary, '')), '');
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  if char_length(coalesce(note, '')) > 200 then raise exception '사유는 200자까지 쓸 수 있어요.'; end if;
  if char_length(coalesce(summ, '')) > 300 then raise exception '요약은 300자까지 쓸 수 있어요.'; end if;
  if p_action = 'publish' then
    update rate_tips set status = 'published', review_note = null, summary = coalesce(summ, summary),
      published_at = coalesce(published_at, now()), reviewed_at = now() where id = p_id;
  elsif p_action in ('reject', 'revise') then
    if note is null then raise exception '사유를 골라 주세요.'; end if;
    update rate_tips set status = case when p_action = 'reject' then 'rejected' else 'revise' end,
      review_note = note, reviewed_at = now() where id = p_id;
  elsif p_action = 'hide' then
    update rate_tips set status = 'hidden', review_note = note, reviewed_at = now() where id = p_id;
  elsif p_action = 'unhide' then
    update rate_tips set status = 'published', review_note = null, published_at = coalesce(published_at, now()), reviewed_at = now()
      where id = p_id and status = 'hidden';
  else
    raise exception '알 수 없는 처리예요.';
  end if;
  if not found then raise exception '찾을 수 없는 글이에요.'; end if;
end $$;

create or replace function public.admin_resolve_tip_report(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.'; end if;
  update rate_tip_reports set status = 'done' where id = p_id;
end $$;

revoke execute on function public.admin_review_tip(bigint, text, text, text), public.admin_resolve_tip_report(bigint) from public, anon;
grant execute on function public.admin_review_tip(bigint, text, text, text), public.admin_resolve_tip_report(bigint) to authenticated;
grant execute on function public.rate_tip_block_reason(text) to anon, authenticated;
