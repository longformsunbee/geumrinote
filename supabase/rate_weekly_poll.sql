-- 금리공감 주간 금리 브리핑 '이번 주 대출 금리, 체감은?' 투표 (2026-12-13 대표님 결정, 공감 아이디어 2번)
-- 아파트공감과 같은 Supabase 프로젝트. 새 표·함수는 rate_ 접두어를 쓴다. 여러 번 실행해도 된다.
--
-- 원칙
--  * 로그인 없이 투표한다. 브라우저마다 만든 임의 번호(client_id, localStorage)로 한 호(주)에 한 표만 센다.
--    이 번호는 누구인지와 이어지지 않는다. IP·연락처는 저장하지 않는다.
--  * 고르기: up(올랐다)·same(비슷하다)·down(내렸다). 다른 것을 고르면 바뀌고, null 을 보내면 취소된다.
--  * 표에 직접 쓰거나 읽을 수 없다. 투표는 rate_weekly_vote 함수로만, 결과는 rate_weekly_vote_counts 로만 본다.
--  * 호 번호는 브리핑 발행일(YYYY-MM-DD). 한국 날짜로 최근 14일 안의 호에만 투표할 수 있다.
--  * 도배 방지: 한 호에 10분 동안 새 투표 60개까지, 한 브라우저는 하루 새 투표 10개까지.

create table if not exists public.rate_weekly_votes (
  issue text not null check (issue ~ '^\d{4}-\d{2}-\d{2}$'),
  client_id uuid not null,
  choice text not null check (choice in ('up', 'same', 'down')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (issue, client_id)
);
create index if not exists rate_weekly_votes_recent on public.rate_weekly_votes (issue, created_at);
create index if not exists rate_weekly_votes_client on public.rate_weekly_votes (client_id, created_at);

create table if not exists public.rate_weekly_vote_counts (
  issue text primary key,
  up int not null default 0 check (up >= 0),
  same int not null default 0 check (same >= 0),
  down int not null default 0 check (down >= 0),
  updated_at timestamptz not null default now()
);

alter table public.rate_weekly_votes enable row level security;
alter table public.rate_weekly_vote_counts enable row level security;
revoke all on public.rate_weekly_votes, public.rate_weekly_vote_counts from anon, authenticated;

-- 결과는 누구나 본다
grant select on public.rate_weekly_vote_counts to anon, authenticated;
drop policy if exists rate_weekly_vote_counts_read on public.rate_weekly_vote_counts;
create policy rate_weekly_vote_counts_read on public.rate_weekly_vote_counts for select to anon, authenticated using (true);

-- 투표·바꾸기·취소(p_choice = null). 바뀐 뒤의 결과 {up, same, down} 을 돌려준다.
create or replace function public.rate_weekly_vote(p_issue text, p_client uuid, p_choice text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  d date;
  today date := (now() at time zone 'Asia/Seoul')::date;
  r rate_weekly_vote_counts;
begin
  if p_issue is null or p_issue !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception '투표할 주가 올바르지 않아요.' using errcode = '22023';
  end if;
  begin
    d := p_issue::date;
  exception when others then
    raise exception '투표할 주가 올바르지 않아요.' using errcode = '22023';
  end;
  if d > today + 1 or d < today - 14 then
    raise exception '이 주의 투표는 마감됐어요.' using errcode = 'P0001';
  end if;
  if p_client is null or (p_choice is not null and p_choice not in ('up', 'same', 'down')) then
    raise exception '잠시 후 다시 골라 주세요.' using errcode = '22023';
  end if;

  if p_choice is null then
    delete from rate_weekly_votes where issue = p_issue and client_id = p_client;
  elsif exists (select 1 from rate_weekly_votes where issue = p_issue and client_id = p_client) then
    update rate_weekly_votes set choice = p_choice, updated_at = now()
      where issue = p_issue and client_id = p_client and choice <> p_choice;
  else
    if (select count(*) from rate_weekly_votes where issue = p_issue and created_at > now() - interval '10 minutes') >= 60
       or (select count(*) from rate_weekly_votes where client_id = p_client and created_at > now() - interval '1 day') >= 10 then
      raise exception '잠시 후 다시 골라 주세요.' using errcode = 'P0001';
    end if;
    insert into rate_weekly_votes (issue, client_id, choice) values (p_issue, p_client, p_choice) on conflict do nothing;
  end if;

  -- 결과는 매번 투표 표에서 다시 센다(어긋날 일이 없게)
  insert into rate_weekly_vote_counts as c (issue, up, same, down, updated_at)
    select p_issue,
           count(*) filter (where choice = 'up'),
           count(*) filter (where choice = 'same'),
           count(*) filter (where choice = 'down'),
           now()
      from rate_weekly_votes where issue = p_issue
    on conflict (issue) do update set up = excluded.up, same = excluded.same, down = excluded.down, updated_at = now()
    returning * into r;
  return json_build_object('up', r.up, 'same', r.same, 'down', r.down);
end;
$$;

revoke execute on function public.rate_weekly_vote(text, uuid, text) from public;
grant execute on function public.rate_weekly_vote(text, uuid, text) to anon, authenticated;
