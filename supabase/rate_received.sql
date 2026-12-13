-- 금리공감 '나도 이 금리 받았어요' 익명 공유 (2026-12-13 대표님 결정, 공감 아이디어 4번)
-- 아파트공감과 같은 Supabase 프로젝트. 아파트공감 schema(profiles, is_admin, is_banned)를 그대로 쓴다.
-- 새 표·함수는 rate_ 접두어를 쓴다. 여러 번 실행해도 된다.
--
-- 원칙 (대표님 결정 2026-12-13)
--  * 카카오 로그인(금리 꿀팁과 같은 계정)한 사람만 남긴다. 한 사람이 같은 상품·은행에는 한 개만(다시 남기면 고쳐짐).
--  * 한 사람의 값은 아무에게도(본인 빼고) 보이지 않는다. 사이트에는 상품·은행별로 최근 12개월 값이 5개 이상일 때만
--    '가운데 절반 범위'(하위 25% ~ 상위 25% 지점)와 개수만 보인다(rate_received_ranges).
--  * 상품·은행은 금리비교 표에 있는 것만 받는다. 금리는 상품마다 말이 되는 범위만 받는다.
--  * 본인은 언제든 지울 수 있고, 탈퇴하면 함께 지워진다(profiles on delete cascade).

create table if not exists public.rate_received (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  product text not null check (product in ('mortgage', 'jeonse', 'credit')),
  bank text not null check (bank in (
    'KB국민은행', '신한은행', '하나은행', '우리은행', 'NH농협은행', 'IBK기업은행', 'SC제일은행', 'Sh수협은행',
    'iM뱅크', 'BNK부산은행', 'BNK경남은행', '광주은행', '전북은행', '제주은행', '카카오뱅크', '케이뱅크', '토스뱅크')),
  rate numeric(4, 2) not null check (
    (product in ('mortgage', 'jeonse') and rate between 1.5 and 12)
    or (product = 'credit' and rate between 3 and 20)),
  got_month date not null check (got_month = date_trunc('month', got_month)::date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product, bank)
);
create index if not exists rate_received_group on public.rate_received (product, bank, got_month);

alter table public.rate_received enable row level security;
revoke all on public.rate_received from anon, authenticated;

-- 본인 것만 보고 지운다. 남기기·고치기는 rate_received_save 로만(검사·한도를 한곳에서).
grant select, delete on public.rate_received to authenticated;
drop policy if exists rate_received_read_own on public.rate_received;
create policy rate_received_read_own on public.rate_received for select to authenticated using (user_id = auth.uid());
drop policy if exists rate_received_delete_own on public.rate_received;
create policy rate_received_delete_own on public.rate_received for delete to authenticated using (user_id = auth.uid());

-- 남기기·고치기. 받은 달은 1980년 1월부터 이번 달까지(2026-12-14 대표님 요청으로 넓힘). 사이트에 보이는 범위는 그대로 최근 12개월만.
create or replace function public.rate_received_save(p_product text, p_bank text, p_rate numeric, p_month date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  this_month date := date_trunc('month', now() at time zone 'Asia/Seoul')::date;
begin
  if uid is null then
    raise exception '카카오로 로그인한 뒤 남길 수 있어요.' using errcode = '42501';
  end if;
  if public.is_banned() then
    raise exception '지금은 남길 수 없는 계정이에요.' using errcode = '42501';
  end if;
  if p_month is null or p_month <> date_trunc('month', p_month)::date or p_month > this_month or p_month < date '1980-01-01' then
    raise exception '받은 달은 1980년 1월부터 이번 달 사이에서 골라 주세요.' using errcode = '22023';
  end if;
  if not exists (select 1 from rate_received where user_id = uid and product = p_product and bank = p_bank)
     and (select count(*) from rate_received where user_id = uid) >= 10 then
    raise exception '한 사람이 남길 수 있는 금리는 10개까지예요. 지난 것을 지우고 남겨 주세요.' using errcode = 'P0001';
  end if;
  begin
    insert into rate_received (user_id, product, bank, rate, got_month)
      values (uid, p_product, p_bank, round(p_rate, 2), p_month)
      on conflict (user_id, product, bank) do update
        set rate = excluded.rate, got_month = excluded.got_month, updated_at = now();
  exception when check_violation then
    raise exception '상품·은행·금리를 다시 확인해 주세요. 금리는 주담대·전세 1.5~12%%, 신용 3~20%% 안에서 받아요.' using errcode = '22023';
  end;
end;
$$;
revoke execute on function public.rate_received_save(text, text, numeric, date) from public;
grant execute on function public.rate_received_save(text, text, numeric, date) to authenticated;

-- 사이트에 보이는 값: 최근 12개월, 5개 이상인 상품·은행만, 가운데 절반 범위와 개수.
create or replace function public.rate_received_ranges()
returns table (product text, bank text, n int, lo numeric, hi numeric)
language sql
stable
security definer
set search_path = public
as $$
  select r.product, r.bank, count(*)::int,
         round(percentile_cont(0.25) within group (order by r.rate)::numeric, 2),
         round(percentile_cont(0.75) within group (order by r.rate)::numeric, 2)
    from rate_received r
   where r.got_month >= (date_trunc('month', now() at time zone 'Asia/Seoul') - interval '11 months')::date
   group by r.product, r.bank
  having count(*) >= 5
$$;
revoke execute on function public.rate_received_ranges() from public;
grant execute on function public.rate_received_ranges() to anon, authenticated;

-- 운영진 검수 화면용: 5개가 안 된 것까지 상품·은행별 개수. 범위는 5개 이상일 때만(적을 때 한 사람 값을 짐작하지 않게)
create or replace function public.admin_rate_received_summary()
returns table (product text, bank text, n int, lo numeric, hi numeric, latest timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.' using errcode = '42501'; end if;
  return query
    select r.product, r.bank, count(*)::int,
           case when count(*) >= 5 then round(percentile_cont(0.25) within group (order by r.rate)::numeric, 2) end,
           case when count(*) >= 5 then round(percentile_cont(0.75) within group (order by r.rate)::numeric, 2) end,
           max(r.updated_at)
      from rate_received r
     where r.got_month >= (date_trunc('month', now() at time zone 'Asia/Seoul') - interval '11 months')::date
     group by r.product, r.bank
     order by count(*) desc;
end;
$$;
revoke execute on function public.admin_rate_received_summary() from public;
grant execute on function public.admin_rate_received_summary() to authenticated;
