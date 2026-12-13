// 금리 꿀팁: 빌드(배포) 때만 쓰는 공개 글 읽기. 브라우저 코드에서 쓰지 않는다.
// 공개 키(anon)로 읽으므로 RLS 가 '공개(published)' 글만 돌려준다. 여기서도 status=published 로 한 번 더 거른다.
// Supabase 주소·키가 없거나(아직 연결 전) 표가 없으면 빈 목록 → 목록 화면은 빈 상태 안내만 보여 준다.
// 개발 미리보기(npm run dev)에서 PUBLIC_TIPS_SAMPLE=1 이면 tests/fixtures/tips-sample.json(화면 확인용 예시)을 쓴다.
// 예시는 운영 빌드에 절대 들어가지 않는다(import.meta.env.DEV 일 때만).
import type { PublicTip } from './tips';

const SELECT = 'id,kind,product,base_month,tags,title,one_liner,body,institution,rate_got,rate_before,summary,is_operator,empathy_count,created_at,updated_at,published_at,author:profiles!rate_tips_author_id_fkey(nickname)';

async function readAll(base: string, key: string): Promise<PublicTip[]> {
  const rows: PublicTip[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${base}/rest/v1/rate_tips?select=${SELECT}&status=eq.published&order=id`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const page = (await r.json()) as PublicTip[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

let p: Promise<PublicTip[]> | null = null;
export function publicTips(): Promise<PublicTip[]> {
  p ??= (async () => {
    if (import.meta.env.DEV && import.meta.env.PUBLIC_TIPS_SAMPLE === '1') {
      const m = import.meta.glob<PublicTip[]>('/tests/fixtures/tips-sample.json', { import: 'default', eager: true });
      return Object.values(m)[0] ?? [];
    }
    const base = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
    const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
    if (!base || !key) return [];
    return readAll(base, key).catch((e) => { console.warn('[build] 금리 꿀팁을 못 읽어 빈 목록으로 만들어요:', e); return []; });
  })();
  return p;
}
