-- 금리공감 '같이 기다려요' 브라우저 알림 (2026-12-13 대표님 결정, 공감 아이디어 3번)
-- 아파트공감과 같은 Supabase 프로젝트. 새 표·함수는 rate_ 접두어. 여러 번 실행해도 된다.
--
-- 원칙
--  * 연락처·로그인을 받지 않는다. 브라우저가 만든 알림 주소(endpoint)와 암호 키, 고른 알림 종류·지역·목표 금리만 보관한다.
--  * 알림 주소는 본인 브라우저만 안다. 설정 보기·고치기·끄기는 그 주소로만 한다(rate_push_get/save/delete).
--  * 표는 직접 읽고 쓸 수 없다(RLS). 보내기는 GitHub Actions 의 발송 스크립트가 service role 로 한다.
--  * 알림을 끄면 바로 지우고, 브라우저가 만료를 알리면 지우고, 12개월 동안 설정을 다시 저장하지 않으면 발송 스크립트가 지운다.
--  * 금융기관 특판상품 알림: 대표님이 올린 상품안내장을 '특판 알림을 신청한 사람'에게만 그대로 전한다.
--    공개 소식 목록(rate_push_log)에는 올리지 않는다. 안내장 보기 주소는 추측할 수 없는 uuid.

-- 알림 종류: base 기준금리 인하 · cofix 코픽스 하락 · target 은행 금리 목표치 · loanreg 대출 규제 발표
--           special 금융기관 특판상품 · realreg 부동산 규제지역 소식 · apply 청약 정보(지역) · redev 재건축·재개발 소식(지역)
create table if not exists public.rate_push_subs (
  id bigint generated always as identity primary key,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  topics text[] not null check (cardinality(topics) between 1 and 8
    and topics <@ array['base', 'cofix', 'target', 'loanreg', 'special', 'realreg', 'apply', 'redev']),
  regions text[] not null default '{}' check (cardinality(regions) <= 17
    and regions <@ array['seoul', 'gyeonggi', 'incheon', 'busan', 'daegu', 'gwangju', 'daejeon', 'ulsan', 'sejong',
                         'gangwon', 'chungbuk', 'chungnam', 'jeonbuk', 'jeonnam', 'gyeongbuk', 'gyeongnam', 'jeju']),
  targets jsonb not null default '[]' check (jsonb_typeof(targets) = 'array' and jsonb_array_length(targets) <= 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sent_at timestamptz
);
alter table public.rate_push_subs enable row level security;
revoke all on public.rate_push_subs from anon, authenticated;

-- 운영자가 보내는 알림(특판 안내장, 규제 소식). 발송 스크립트가 1시간마다 'pending' 을 보낸다.
create table if not exists public.rate_push_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('special', 'realreg', 'loanreg')),
  title text not null check (length(title) between 2 and 60),
  body text not null default '' check (length(body) <= 300),
  url text check (url is null or (url ~ '^(/|https://)' and length(url) <= 500)),
  institution text check (institution is null or institution in ('NH농협', 'MG새마을금고', 'CU신협', 'Sh수협', '산림조합')),
  file_path text check (file_path is null or (file_path ~ '^[a-z0-9/_.-]+$' and length(file_path) <= 200)),
  expires_on date,
  status text not null default 'pending' check (status in ('pending', 'sent', 'canceled')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_n int,
  check (kind <> 'special' or (institution is not null and file_path is not null))
);
alter table public.rate_push_outbox enable row level security;
revoke all on public.rate_push_outbox from anon, authenticated;
grant select on public.rate_push_outbox to authenticated;
drop policy if exists rate_push_outbox_admin on public.rate_push_outbox;
create policy rate_push_outbox_admin on public.rate_push_outbox for select to authenticated using (public.is_admin());

-- 공개 소식 목록(/alerts/ '최근 소식'). 특판은 넣지 않는다. 발송 스크립트가 쓴다.
create table if not exists public.rate_push_log (
  id bigint generated always as identity primary key,
  topic text not null check (topic in ('base', 'cofix', 'loanreg', 'realreg', 'apply', 'redev')),
  title text not null check (length(title) <= 80),
  body text not null default '' check (length(body) <= 400),
  url text check (url is null or length(url) <= 500),
  region text,
  created_at timestamptz not null default now()
);
create index if not exists rate_push_log_recent on public.rate_push_log (created_at desc);
alter table public.rate_push_log enable row level security;
revoke all on public.rate_push_log from anon, authenticated;
grant select on public.rate_push_log to anon, authenticated;
drop policy if exists rate_push_log_read on public.rate_push_log;
create policy rate_push_log_read on public.rate_push_log for select to anon, authenticated using (true);

-- 발송 스크립트가 지난번에 본 값(기준금리·코픽스·공시월·청약 단지·정비사업 단계)을 적어 두는 곳. 아무도 못 읽는다.
create table if not exists public.rate_push_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.rate_push_state enable row level security;
revoke all on public.rate_push_state from anon, authenticated;

-- 목표 금리 검사: [{product, bank, rate}] 최대 5개, 금리비교 표의 상품·은행만
create or replace function public.rate_push_targets_ok(p jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 5 and not exists (
    select 1 from jsonb_array_elements(p) t
     where jsonb_typeof(t) <> 'object'
        or coalesce(t->>'product', '') not in ('mortgage', 'jeonse', 'credit')
        or coalesce(t->>'bank', '') not in (
          'KB국민은행', '신한은행', '하나은행', '우리은행', 'NH농협은행', 'IBK기업은행', 'SC제일은행', 'Sh수협은행',
          'iM뱅크', 'BNK부산은행', 'BNK경남은행', '광주은행', '전북은행', '제주은행', '카카오뱅크', '케이뱅크', '토스뱅크')
        or jsonb_typeof(t->'rate') <> 'number'
        or (t->>'rate')::numeric not between 1.5 and 20
        or (t ? 'hit' and jsonb_typeof(t->'hit') not in ('string', 'null')))
$$;

-- 알림 신청·설정 바꾸기 (같은 알림 주소면 고쳐진다). 목표 금리의 'hit'(도달한 공시월)은 발송 스크립트만 적는다.
create or replace function public.rate_push_save(p_endpoint text, p_p256dh text, p_auth text, p_topics text[], p_regions text[], p_targets jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  clean jsonb;
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception '알림 주소가 올바르지 않아요. 다시 시도해 주세요.' using errcode = '22023';
  end if;
  if not public.rate_push_targets_ok(coalesce(p_targets, '[]'::jsonb)) then
    raise exception '목표 금리는 금리비교 표의 은행·상품으로 5개까지, 1.5~20%% 안에서 정해 주세요.' using errcode = '22023';
  end if;
  -- 브라우저가 보낸 값 중 쓸 것만 남긴다(hit 는 지움: 목표를 다시 저장하면 다시 기다린다)
  select coalesce(jsonb_agg(jsonb_build_object('product', t->>'product', 'bank', t->>'bank', 'rate', round((t->>'rate')::numeric, 2))), '[]'::jsonb)
    into clean from jsonb_array_elements(coalesce(p_targets, '[]'::jsonb)) t;
  if 'target' = any(coalesce(p_topics, '{}')) and jsonb_array_length(clean) = 0 then
    raise exception '은행 금리 목표치를 받으려면 은행과 목표 금리를 하나 이상 정해 주세요.' using errcode = '22023';
  end if;
  if not exists (select 1 from rate_push_subs where endpoint = p_endpoint)
     and (select count(*) from rate_push_subs where created_at > now() - interval '10 minutes') >= 300 then
    raise exception '잠시 뒤에 다시 시도해 주세요.' using errcode = 'P0001';
  end if;
  begin
    insert into rate_push_subs (endpoint, p256dh, auth, topics, regions, targets)
      values (p_endpoint, p_p256dh, p_auth, coalesce(p_topics, '{}'), coalesce(p_regions, '{}'), clean)
      on conflict (endpoint) do update
        set p256dh = excluded.p256dh, auth = excluded.auth, topics = excluded.topics,
            regions = excluded.regions, targets = excluded.targets, updated_at = now();
  exception when check_violation then
    raise exception '알림 종류와 지역을 다시 골라 주세요. 하나 이상 골라야 해요.' using errcode = '22023';
  end;
end;
$$;
revoke execute on function public.rate_push_save(text, text, text, text[], text[], jsonb) from public;
grant execute on function public.rate_push_save(text, text, text, text[], text[], jsonb) to anon, authenticated;

-- 내 설정 보기 (알림 주소를 아는 본인 브라우저만)
create or replace function public.rate_push_get(p_endpoint text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object('topics', s.topics, 'regions', s.regions, 'targets', s.targets, 'updated_at', s.updated_at)
    from rate_push_subs s where s.endpoint = p_endpoint
$$;
revoke execute on function public.rate_push_get(text) from public;
grant execute on function public.rate_push_get(text) to anon, authenticated;

-- 알림 끄기: 바로 지운다
create or replace function public.rate_push_delete(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from rate_push_subs where endpoint = p_endpoint
$$;
revoke execute on function public.rate_push_delete(text) from public;
grant execute on function public.rate_push_delete(text) to anon, authenticated;

-- '함께 기다려요' 숫자: 알림 종류별 신청 수. 5명이 안 되면 0 으로 보낸다(화면은 0 이면 숫자를 숨김).
create or replace function public.rate_push_counts()
returns table (topic text, n int)
language sql
stable
security definer
set search_path = public
as $$
  select t, case when count(*) >= 5 then count(*)::int else 0 end
    from rate_push_subs s, unnest(s.topics) t
   group by t
$$;
revoke execute on function public.rate_push_counts() from public;
grant execute on function public.rate_push_counts() to anon, authenticated;

-- 특판 안내장 보기 (/alerts/special/?id=). 알림을 받은 사람만 주소를 안다. 기한이 지나면 보이지 않는다.
create or replace function public.rate_push_special(p_id uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object('title', o.title, 'body', o.body, 'institution', o.institution, 'file_path', o.file_path,
                           'expires_on', o.expires_on, 'sent_at', o.sent_at)
    from rate_push_outbox o
   where o.id = p_id and o.kind = 'special' and o.status = 'sent'
     and (o.expires_on is null or o.expires_on >= (now() at time zone 'Asia/Seoul')::date)
$$;
revoke execute on function public.rate_push_special(uuid) from public;
grant execute on function public.rate_push_special(uuid) to anon, authenticated;

-- 운영자: 보낼 알림 넣기. 1시간 안에 발송 스크립트가 보낸다. 보내기 전에는 취소할 수 있다.
create or replace function public.admin_push_enqueue(p_kind text, p_title text, p_body text, p_url text, p_institution text, p_file text, p_expires date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.' using errcode = '42501'; end if;
  begin
    insert into rate_push_outbox (kind, title, body, url, institution, file_path, expires_on)
      values (p_kind, btrim(p_title), coalesce(btrim(p_body), ''), nullif(btrim(p_url), ''), p_institution, p_file, p_expires)
      returning id into new_id;
  exception when check_violation then
    raise exception '알림 종류·제목(2~60자)·내용(300자까지)을 확인해 주세요. 특판은 금융기관과 안내장 파일이 있어야 해요.' using errcode = '22023';
  end;
  return new_id;
end;
$$;
revoke execute on function public.admin_push_enqueue(text, text, text, text, text, text, date) from public;
grant execute on function public.admin_push_enqueue(text, text, text, text, text, text, date) to authenticated;

create or replace function public.admin_push_cancel(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.' using errcode = '42501'; end if;
  update rate_push_outbox set status = 'canceled' where id = p_id and status = 'pending';
  if not found then raise exception '이미 보냈거나 없는 알림이에요.' using errcode = 'P0001'; end if;
end;
$$;
revoke execute on function public.admin_push_cancel(uuid) from public;
grant execute on function public.admin_push_cancel(uuid) to authenticated;

-- 운영자: 알림 종류·지역별 신청 수 (몇 명인지만)
create or replace function public.admin_push_stats()
returns table (what text, key text, n int)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '운영진만 할 수 있어요.' using errcode = '42501'; end if;
  return query
    select 'all'::text, ''::text, count(*)::int from rate_push_subs
    union all
    select 'topic', t, count(*)::int from rate_push_subs s, unnest(s.topics) t group by t
    union all
    select 'region', r, count(*)::int from rate_push_subs s, unnest(s.regions) r group by r;
end;
$$;
revoke execute on function public.admin_push_stats() from public;
grant execute on function public.admin_push_stats() to authenticated;
