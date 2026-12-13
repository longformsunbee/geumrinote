// 주간 금리 브리핑 '이번 주 대출 금리, 체감은?' 투표 (2026-12-13, 공감 아이디어 2번).
// DB: supabase/rate_weekly_poll.sql. 호 번호는 브리핑 발행일(weekly.json 의 issue.id).

/** 결과(비율)는 이만큼 모여야 보여 준다. 몇 명뿐일 때 한쪽으로 쏠린 숫자가 오해를 부르지 않게 */
export const POLL_SHOW_MIN = 10;
/** 투표를 사이트에 연 날. 개인정보처리방침 변경 내역에 쓴다. 열기 전에는 ''. */
export const POLL_OPEN_DATE: string = '2026-12-13';
/** 화면에 투표를 그릴지: 연 날이 정해졌거나, 내 컴퓨터 미리보기(dev)일 때만. 실수로 먼저 올라가지 않게 */
export const POLL_LIVE = POLL_OPEN_DATE !== '' || import.meta.env.DEV;

export type PollChoice = 'up' | 'same' | 'down';
export const POLL_CHOICES: { v: PollChoice; label: string; icon: string }[] = [
  { v: 'up', label: '올랐다', icon: '↑' },
  { v: 'same', label: '비슷하다', icon: '→' },
  { v: 'down', label: '내렸다', icon: '↓' },
];
export type PollCounts = Record<PollChoice, number>;
export const POLL_ISSUE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const pollTotal = (c: PollCounts) => c.up + c.same + c.down;

/** 비율(%) 정수. 합이 100 이 되게 나머지가 큰 칸부터 1씩 더한다. 0명이면 모두 0 */
export function pollPercents(c: PollCounts): PollCounts {
  const t = pollTotal(c);
  if (!t) return { up: 0, same: 0, down: 0 };
  const keys: PollChoice[] = ['up', 'same', 'down'];
  const raw = keys.map((k) => (c[k] * 100) / t);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i] += 1; left -= 1; } });
  return { up: out[0], same: out[1], down: out[2] };
}

/** 결과 아래 안내 문구 */
export function pollStatusText(total: number, min: number, mine: PollChoice | null): string {
  if (total >= min) return `${total.toLocaleString('ko-KR')}명이 답했어요${mine ? ` · 나는 '${POLL_CHOICES.find((c) => c.v === mine)!.label}'` : ''}`;
  if (mine) return `골랐어요. ${min}명 이상 모이면 결과를 보여 드려요.`;
  return '';
}
