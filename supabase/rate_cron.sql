-- 금리공감 예약 작업을 Supabase 시계(pg_cron)로 돌리기 (2026-12-14 대표님 결정)
-- 왜: GitHub Actions 예약(schedule)이 이 저장소에서 12시간씩 늦거나 아예 건너뛰었다
--     (알림 발송·꿀팁 갱신은 예약 실행 0번, 매일 갱신은 06시 예정이 18~20시에 돎).
-- 어떻게: pg_cron 이 정해진 시각에 pg_net 으로 GitHub API(workflow_dispatch)를 불러 워크플로를 돌린다.
--     GitHub 쪽 워크플로에서는 schedule 을 빼고 workflow_dispatch 만 남긴다(늦게 온 예약과 겹치지 않게).
-- 토큰: GitHub fine-grained 토큰(저장소 longformsunbee/geumrinote 하나, Actions: Read and write 만).
--     대표님이 Supabase Vault 에 이름 'rate_github_dispatch_token' 으로 직접 넣는다. 이 파일에는 값이 없다.
--     토큰 만료일이 지나면 새로 만들어 vault.update_secret 로 바꿔야 한다.
-- 아파트공감과 같은 Supabase 프로젝트. 함수·작업 이름은 rate_ 로 시작한다. 여러 번 실행해도 된다.
-- 시각은 UTC 기준(한국 시간 = UTC + 9).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 워크플로 한 개 돌리기. 반환값은 pg_net 요청 번호(net._http_response 에서 결과 확인).
create or replace function public.rate_gh_dispatch(p_workflow text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  tok text;
begin
  if p_workflow not in ('push-send.yml', 'tips-refresh.yml', 'data-update.yml') then
    raise exception '허용되지 않은 워크플로: %', p_workflow;
  end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'rate_github_dispatch_token' limit 1;
  if tok is null or tok = '' then
    raise exception 'Vault 에 rate_github_dispatch_token 이 없습니다';
  end if;
  return net.http_post(
    url := 'https://api.github.com/repos/longformsunbee/geumrinote/actions/workflows/' || p_workflow || '/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || tok,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'geumrigonggam-cron',
      'Content-Type', 'application/json'),
    timeout_milliseconds := 10000
  );
end;
$$;
revoke execute on function public.rate_gh_dispatch(text) from public, anon, authenticated;

-- 예약 (같은 이름이면 cron.schedule 이 덮어쓴다)
select cron.schedule('rate_push_send',    '10 23,0-12 * * *', $$select public.rate_gh_dispatch('push-send.yml')$$);    -- 한국 08:10~21:10 매시
select cron.schedule('rate_tips_refresh', '23 * * * *',       $$select public.rate_gh_dispatch('tips-refresh.yml')$$); -- 매시 23분
select cron.schedule('rate_data_update',  '0 21 * * *',       $$select public.rate_gh_dispatch('data-update.yml')$$);  -- 한국 06:00

-- 확인용:
--   select jobname, schedule, active from cron.job where jobname like 'rate_%';
--   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
--   select id, status_code, content, created from net._http_response order by created desc limit 5;  -- 204 면 성공
