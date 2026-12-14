-- 아파트 단지·타입별 한도 계산용 가격 (2026-12-14 대표님 결정: 시세는 공개 저장소·사이트 코드에 넣지 않고 Supabase 에만 둔다)
-- 화면에는 시세 금액과 출처 표기를 보여주지 않는다. 고객이 고른 타입 1개의 값만 rate_apt_price_of 로 받아 계산한다.
-- 단지 이름·면적 목록은 public/apt/<시도>.json (가격 없음).
-- 올리기: scripts/apt-db.py 로 엑셀을 변환한 뒤 scripts/apt-db-upload.mjs 가 rate_apt_load 로 나눠 보낸다.
--   올리기 토큰 값은 로컬 .env 의 APT_LOAD_TOKEN 에만 있고, 여기에는 sha256 값만 넣는다.
-- 아파트공감과 같은 Supabase 프로젝트. 이름은 rate_ 로 시작한다. 여러 번 실행해도 된다.

create table if not exists public.rate_apt_price (
  cid text not null,              -- 단지 id (시도·시군구·지번·단지명으로 만든 고정값)
  type text not null,             -- 타입 이름 (공급면적 반올림, 예: 116㎡)
  price bigint not null check (price > 0),  -- 원
  src text not null check (src in ('kb', 'ai')),  -- kb: 정식 시세, ai: 추정 시세(참고용 표시)
  ref_date date,                  -- 시세 기준일 (추정 시세는 없음)
  updated_at timestamptz not null default now(),
  primary key (cid, type)
);
alter table public.rate_apt_price enable row level security;
revoke all on public.rate_apt_price from anon, authenticated;

create table if not exists public.rate_apt_loader (
  id int primary key default 1 check (id = 1),
  token_hash text not null
);
alter table public.rate_apt_loader enable row level security;
revoke all on public.rate_apt_loader from anon, authenticated;
insert into public.rate_apt_loader (id, token_hash) values (1, '__TOKEN_HASH__')
  on conflict (id) do update set token_hash = excluded.token_hash;

-- 고른 타입 1개의 가격
create or replace function public.rate_apt_price_of(p_cid text, p_type text)
returns table (price bigint, src text, ref_date date)
language sql stable security definer set search_path = public
as $$
  select p.price, p.src, p.ref_date from public.rate_apt_price p where p.cid = p_cid and p.type = p_type limit 1;
$$;
revoke all on function public.rate_apt_price_of(text, text) from public;
grant execute on function public.rate_apt_price_of(text, text) to anon, authenticated;

-- 가격 올리기 (토큰 확인, 한 번에 5,000줄까지, 같은 단지·타입은 덮어씀)
create or replace function public.rate_apt_load(p_token text, p_rows jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if not exists (select 1 from public.rate_apt_loader where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')) then
    raise exception 'denied';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'rows must be an array of at most 5000';
  end if;
  insert into public.rate_apt_price (cid, type, price, src, ref_date, updated_at)
  select r->>'c', r->>'t', (r->>'p')::bigint, r->>'s', nullif(r->>'d', '')::date, now()
  from jsonb_array_elements(p_rows) r
  on conflict (cid, type) do update
    set price = excluded.price, src = excluded.src, ref_date = excluded.ref_date, updated_at = now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.rate_apt_load(text, jsonb) from public;
grant execute on function public.rate_apt_load(text, jsonb) to anon;

-- 확인용
select count(*) as rows_now from public.rate_apt_price;
