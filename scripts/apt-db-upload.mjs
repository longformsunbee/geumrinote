// .apt-prices/<파일>.json (scripts/apt-db.py 결과) → Supabase rate_apt_price (supabase/rate_apt_price.sql).
// 로컬 .env 의 PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, APT_LOAD_TOKEN 을 쓴다. 값은 출력하지 않는다.
// 사용: node scripts/apt-db-upload.mjs .apt-prices/<파일>.json
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('사용: node scripts/apt-db-upload.mjs .apt-prices/<파일>.json'); process.exit(1); }

const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim()]));
const { PUBLIC_SUPABASE_URL: base, PUBLIC_SUPABASE_ANON_KEY: key, APT_LOAD_TOKEN: token } = env;
if (!base || !key || !token) { console.error('.env 에 PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY / APT_LOAD_TOKEN 이 필요합니다'); process.exit(1); }

const rows = JSON.parse(readFileSync(file, 'utf8'));
const SIZE = 4000;
let done = 0;
for (let i = 0; i < rows.length; i += SIZE) {
  const part = rows.slice(i, i + SIZE);
  const res = await fetch(`${base}/rest/v1/rpc/rate_apt_load`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token, p_rows: part }),
  });
  if (!res.ok) { console.error(`실패 (${i}~): ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
  done += Number(await res.json());
  console.log(`${Math.min(i + SIZE, rows.length)} / ${rows.length}`);
}
console.log(`완료: ${done}줄 반영`);
