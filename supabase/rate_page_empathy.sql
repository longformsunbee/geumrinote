-- 금리공감 Q&A·가이드 글 끝 '나도 같은 고민이에요' 버튼 (2026-12-13 대표님 결정, 공감 아이디어 1번)
-- 아파트공감과 같은 Supabase 프로젝트. 새 표·함수는 rate_ 접두어를 쓴다. 여러 번 실행해도 된다.
--
-- 원칙
--  * 로그인 없이 누른다. 사람 대신 브라우저마다 만든 임의 번호(client_id, localStorage)로 한 글에 한 번만 센다.
--    이 번호는 누구인지와 이어지지 않는다. IP·연락처는 저장하지 않는다.
--  * 표에 직접 쓰거나 읽을 수 없다. 누르기·취소는 rate_page_empathize 함수로만, 숫자는 rate_page_empathy_counts 로만 본다.
--  * 도배 방지: 한 글에 10분 동안 새 공감 30개까지, 한 브라우저는 하루 50개 글까지.
--  * 글 주소 형식(qna/…, guide/…)만 받는다.

create table if not exists public.rate_page_empathies (
  page_key text not null check (page_key ~ '^(qna|guide)/[a-z0-9][a-z0-9-]{0,99}$'),
  client_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (page_key, client_id)
);
create index if not exists rate_page_empathies_recent on public.rate_page_empathies (page_key, created_at);
create index if not exists rate_page_empathies_client on public.rate_page_empathies (client_id, created_at);

create table if not exists public.rate_page_empathy_counts (
  page_key text primary key,
  n int not null default 0 check (n >= 0),
  updated_at timestamptz not null default now()
);

alter table public.rate_page_empathies enable row level security;
alter table public.rate_page_empathy_counts enable row level security;
revoke all on public.rate_page_empathies, public.rate_page_empathy_counts from anon, authenticated;

-- 숫자는 누구나 본다
grant select on public.rate_page_empathy_counts to anon, authenticated;
drop policy if exists rate_page_emp_counts_read on public.rate_page_empathy_counts;
create policy rate_page_emp_counts_read on public.rate_page_empathy_counts for select to anon, authenticated using (true);

-- 누르기(p_on=true)·취소(p_on=false). 바뀐 뒤의 숫자를 돌려준다.
create or replace function public.rate_page_empathize(p_key text, p_client uuid, p_on boolean)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  cnt int;
  hit int;
begin
  if p_key is null or p_key !~ '^(qna|guide)/[a-z0-9][a-z0-9-]{0,99}$' then
    raise exception '글 주소가 올바르지 않아요.' using errcode = '22023';
  end if;
  if p_client is null then
    raise exception '잠시 후 다시 눌러 주세요.' using errcode = '22023';
  end if;

  if p_on then
    if exists (select 1 from rate_page_empathies where page_key = p_key and client_id = p_client) then
      return coalesce((select n from rate_page_empathy_counts where page_key = p_key), 0);
    end if;
    if (select count(*) from rate_page_empathies where page_key = p_key and created_at > now() - interval '10 minutes') >= 30
       or (select count(*) from rate_page_empathies where client_id = p_client and created_at > now() - interval '1 day') >= 50 then
      raise exception '잠시 후 다시 눌러 주세요.' using errcode = 'P0001';
    end if;
    insert into rate_page_empathies (page_key, client_id) values (p_key, p_client) on conflict do nothing;
  else
    delete from rate_page_empathies where page_key = p_key and client_id = p_client;
  end if;
  get diagnostics hit = row_count;

  if hit > 0 then
    insert into rate_page_empathy_counts (page_key, n, updated_at)
      values (p_key, greatest(case when p_on then 1 else 0 end, 0), now())
      on conflict (page_key) do update
        set n = greatest(rate_page_empathy_counts.n + case when p_on then 1 else -1 end, 0), updated_at = now();
  end if;
  return coalesce((select n from rate_page_empathy_counts where page_key = p_key), 0);
end;
$$;

revoke execute on function public.rate_page_empathize(text, uuid, boolean) from public;
grant execute on function public.rate_page_empathize(text, uuid, boolean) to anon, authenticated;
