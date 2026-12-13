// '같이 기다려요' 브라우저 알림 (2026-12-13 대표님 결정, 공감 아이디어 3번). DB: supabase/rate_push.sql
// 연락처·로그인 없이 브라우저 알림(웹 푸시)으로 보낸다. 발송: scripts/push-send.mjs (GitHub Actions, 08~21시 1시간마다)

/** 사이트에 연 날. 열기 전에는 '' (dev 미리보기에서만 보임) */
export const PUSH_OPEN_DATE: string = '2026-12-14';
export const PUSH_LIVE = PUSH_OPEN_DATE !== '' || import.meta.env.DEV;

/** 알림 서명용 공개 키(VAPID). 짝이 되는 비밀 키는 GitHub 저장소 비밀값 VAPID_PRIVATE_KEY 에만 둔다 */
export const VAPID_PUBLIC = 'BCRmSBHmVFNg6b8fci2UfJ7HvIKET0YwoVvYMZthK2IIprfmvaCK7lBbGA6ybZHoJMGtpwPVQ4npALjqul0wB-8';

/** '함께 기다려요' 숫자는 이만큼 모여야 보인다 (DB rate_push_counts 와 같아야 한다) */
export const PUSH_SHOW_MIN = 5;
export const PUSH_MAX_TARGETS = 5;

/** 알림 종류. 순서·값은 DB topics 검사와 같아야 한다 */
export const PUSH_TOPICS = [
  { v: 'base', group: 'rate', label: '기준금리 인하', desc: '한국은행이 기준금리를 내리면 알려 드려요.' },
  { v: 'cofix', group: 'rate', label: '코픽스 하락', desc: '매달 15일 발표되는 코픽스가 지난달보다 내려가면 알려 드려요. 변동금리 대출을 기다리는 분께 좋아요.' },
  { v: 'target', group: 'rate', label: '은행 금리 목표치', desc: '고른 은행의 공시 평균 금리가 목표 아래로 내려오면 알려 드려요.' },
  { v: 'loanreg', group: 'news', label: '대출 규제 발표', desc: '정부가 LTV·DSR 같은 대출 규제를 바꾸면 운영자가 원문을 확인한 뒤 알려 드려요.' },
  { v: 'special', group: 'news', label: '금융기관 특판상품 알림', desc: '농협·새마을금고·신협·수협·산림조합이 보내온 특판 상품안내장을 그대로 전해 드려요.' },
  { v: 'realreg', group: 'news', label: '부동산 규제 소식', desc: '투기지역·투기과열지구·조정대상지역 지정·해제 같은 국토교통부 발표를 운영자가 확인한 뒤 알려 드려요.' },
  { v: 'apply', group: 'region', label: '청약 정보', desc: '고른 지역에 새 청약 모집공고가 나오면 알려 드려요.' },
  { v: 'redev', group: 'region', label: '재건축·재개발 소식', desc: '고른 지역 정비사업이 조합설립·사업시행인가·관리처분인가 같은 다음 단계로 넘어가면 알려 드려요.' },
] as const;
export type PushTopic = (typeof PUSH_TOPICS)[number]['v'];

/** 지역. 값은 청약 자료(sido)와 같고, 이름은 정비사업 자료(sido)와 같다. DB regions 검사와 순서까지 같아야 한다 */
export const PUSH_REGIONS = [
  { v: 'seoul', label: '서울' }, { v: 'gyeonggi', label: '경기' }, { v: 'incheon', label: '인천' },
  { v: 'busan', label: '부산' }, { v: 'daegu', label: '대구' }, { v: 'gwangju', label: '광주' },
  { v: 'daejeon', label: '대전' }, { v: 'ulsan', label: '울산' }, { v: 'sejong', label: '세종' },
  { v: 'gangwon', label: '강원' }, { v: 'chungbuk', label: '충북' }, { v: 'chungnam', label: '충남' },
  { v: 'jeonbuk', label: '전북' }, { v: 'jeonnam', label: '전남' }, { v: 'gyeongbuk', label: '경북' },
  { v: 'gyeongnam', label: '경남' }, { v: 'jeju', label: '제주' },
] as const;

/** 특판 안내장을 보내오는 금융기관 (DB institution 검사와 같아야 한다) */
export const PUSH_INSTITUTIONS = ['NH농협', 'MG새마을금고', 'CU신협', 'Sh수협', '산림조합'];

export type PushTarget = { product: 'mortgage' | 'jeonse' | 'credit'; bank: string; rate: number; hit?: string | null };

/** 신청 전 화면 검사. 문제가 있으면 안내 문장, 없으면 null */
export function checkPush(topics: string[], regions: string[], targets: PushTarget[]): string | null {
  if (topics.length === 0) return '받을 알림을 하나 이상 골라 주세요.';
  const needRegion = topics.some((t) => t === 'apply' || t === 'redev');
  if (needRegion && regions.length === 0) return '청약·재건축 소식을 받을 지역을 하나 이상 골라 주세요.';
  if (topics.includes('target')) {
    if (targets.length === 0) return '은행 금리 목표치를 받으려면 은행과 목표 금리를 정해 주세요.';
    if (targets.length > PUSH_MAX_TARGETS) return `목표 금리는 ${PUSH_MAX_TARGETS}개까지 정할 수 있어요.`;
    for (const t of targets) {
      if (!t.bank) return '목표 금리의 은행을 골라 주세요.';
      if (!Number.isFinite(t.rate) || t.rate < 1.5 || t.rate > 20) return '목표 금리는 1.5~20% 안에서 적어 주세요.';
    }
  }
  return null;
}

/** 브라우저 알림 신청에 쓰는 키 모양으로 바꾸기 */
export function vapidBytes(b64url: string): Uint8Array {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const s = atob((b64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** 이 브라우저에서 알림을 받을 수 있는지. 아이폰 사파리는 홈 화면에 추가한 뒤에만 된다 */
export function pushSupport(): 'ok' | 'ios-home' | 'no' {
  if (typeof window === 'undefined') return 'no';
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return 'ios-home';
  return ok ? 'ok' : 'no';
}
