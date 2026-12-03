// 사이트 주소 도우미. GitHub Pages 기본 경로(/geumrinote/)를 항상 붙인다.
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** 사이트 안 경로 → 실제 주소. 예: url('rates/') → '/geumrinote/rates/' */
export const url = (path = ''): string => BASE + path.replace(/^\//, '');

/** 현재 주소가 메뉴 항목에 해당하는지 (홈은 정확히 일치할 때만) */
export const isCurrent = (pathname: string, href: string): boolean => {
  const p = pathname.replace(/\/?$/, '/');
  return href === '' ? p === BASE : p.startsWith(BASE + href);
};

/** 헤더 메뉴 (GUIDE 7-1) */
export const MAIN_NAV = [
  { href: 'rates/', label: '금리비교' },
  { href: 'find/', label: '대출 찾기' },
  { href: 'tools/', label: '계산기' },
  { href: 'guide/', label: '가이드' },
] as const;

/** 모바일 하단 탭바 (GUIDE 7-2) */
export const TAB_NAV = [
  { href: '', label: '홈', icon: 'home' },
  { href: 'rates/', label: '금리', icon: 'rate' },
  { href: 'tools/', label: '계산기', icon: 'calc' },
  { href: 'guide/', label: '가이드', icon: 'book' },
  { href: 'consult/', label: '상담', icon: 'chat' },
] as const;
