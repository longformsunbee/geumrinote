// 아파트공감(gonggam.bankapt.co.kr) 상호 연결 (2026-12-12 사용자 요청: 금리노트 ↔ 아파트공감 자연스러운 방문 유도).
// - 아파트공감은 매시간 배포 때 공개 이야기 상위 목록을 /feed/hot.json 으로 내보낸다(아파트공감 저장소에서 만듦).
// - 금리노트는 /feed/indicators.json 으로 기준 지표를 내보내 아파트공감 '오늘의 대출 금리' 위젯이 읽는다.
// - 두 사이트 모두 GitHub Pages(Access-Control-Allow-Origin: *)라 브라우저에서 바로 읽을 수 있다. 개인정보는 주고받지 않는다.
export const GONGGAM = 'https://gonggam.bankapt.co.kr/';
export const GONGGAM_FEED = `${GONGGAM}feed/hot.json`;

/** 아파트공감 주소 + 유입 표시(utm). medium = 금리노트 안에서 어느 자리에서 눌렀는지 */
export const gg = (path: string, medium: string): string => {
  const u = new URL(path.replace(/^\//, ''), GONGGAM);
  u.searchParams.set('utm_source', 'geumrinote');
  u.searchParams.set('utm_medium', medium);
  return u.href;
};

/** /feed/hot.json 한 줄 (아파트공감과 약속한 형식) */
export interface HotStory { id: number; title: string; category: string; status: string; empathy: number; url: string }
export interface HotFeed { updatedAt: string; stories: HotStory[] }

/** 피드 검사: 형식이 다르거나 비면 null (화면은 이야기 목록 없이 안내·버튼만 보인다) */
export function parseFeed(x: unknown, max = 3): HotStory[] | null {
  if (!x || typeof x !== 'object' || !Array.isArray((x as HotFeed).stories)) return null;
  const ok = (x as HotFeed).stories.filter((s) => s && Number.isInteger(s.id) && typeof s.title === 'string' && s.title.trim()
    && typeof s.url === 'string' && s.url.startsWith(GONGGAM) && Number.isFinite(s.empathy));
  return ok.length ? ok.slice(0, max) : null;
}
