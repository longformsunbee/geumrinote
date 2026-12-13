// 금리 꿀팁: 사이트에 올라간 공개 글과 Supabase 의 지금 공개 글이 다른지 본다(.github/workflows/tips-refresh.yml).
// 다르면 changed=true → 사이트를 다시 올린다. 연결 전이거나 조회에 실패하면 changed=false(괜히 배포하지 않음).
// 사용: node scripts/tips-changed.mjs [사이트 주소]   (환경 변수 PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY)
import { appendFileSync } from 'node:fs';
import { tipsStamp, STAMP_SELECT } from '../src/lib/tipsStamp.ts';

const site = (process.argv[2] ?? 'https://www.geumrigonggam.co.kr').replace(/\/$/, '');
const base = process.env.PUBLIC_SUPABASE_URL;
const key = process.env.PUBLIC_SUPABASE_ANON_KEY;

const out = (changed, why) => {
  console.log(`changed=${changed} (${why})`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
};

async function nowStamp() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${base}/rest/v1/rate_tips?select=${STAMP_SELECT}&status=eq.published&order=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
    const page = await r.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return tipsStamp(rows);
}

async function liveStamp() {
  const r = await fetch(`${site}/tips/stamp.json`, { cache: 'no-store' });
  if (r.status === 404) return null;            // 아직 이 기능이 없는 배포 → 다시 올려야 함
  if (!r.ok) throw new Error(`사이트 HTTP ${r.status}`);
  return (await r.json()).stamp ?? null;
}

if (!base || !key) out(false, 'Supabase 주소·공개 키가 없음(연결 전)');
else {
  try {
    const [now, live] = await Promise.all([nowStamp(), liveStamp()]);
    out(now !== live, `지금 ${now} / 사이트 ${live ?? '없음'}`);
  } catch (e) {
    out(false, `조회 실패: ${e instanceof Error ? e.message : e}`);
  }
}
