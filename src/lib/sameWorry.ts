// '나도 같은 고민이에요' 버튼 공용 값과 문구 (src/components/SameWorry.astro, supabase/rate_page_empathy.sql)

/** 이 수 이상일 때만 "N명이 같은 고민이에요"를 보여 준다(적을 때 숫자가 오히려 썰렁해 보이지 않게) */
export const SAME_WORRY_SHOW_MIN = 3;

/** 버튼을 연 날(YYYY-MM-DD). 개인정보처리방침 변경 내역에 쓴다. 배포하는 날 채운다 */
export const SAME_WORRY_OPEN_DATE: string = '2026-12-13';

/** 글 주소 → DB 열쇠. DB 의 형식 검사와 같아야 한다 */
export const sameWorryKey = (kind: 'qna' | 'guide', id: string) => `${kind}/${id}`;
export const SAME_WORRY_KEY_RE = /^(qna|guide)\/[a-z0-9][a-z0-9-]{0,99}$/;

/** 버튼 아래 한 줄 */
export const sameWorryText = (n: number, min: number, mine: boolean): string => {
  if (n >= min) return mine ? `나를 포함해 ${n.toLocaleString('ko-KR')}명이 같은 고민이에요` : `${n.toLocaleString('ko-KR')}명이 같은 고민이에요`;
  return mine ? '공감했어요. 같은 고민이 모이면 숫자로 보여 드려요.' : '';
};
