// 사이트 주소 도우미. astro.config의 base(지금은 '/')를 항상 붙인다.
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** 사이트 안 경로 → 실제 주소. 예: url('rates/') → '/rates/' */
export const url = (path = ''): string => BASE + path.replace(/^\//, '');

/** 현재 주소가 메뉴 항목에 해당하는지 (홈은 정확히 일치할 때만) */
export const isCurrent = (pathname: string, href: string): boolean => {
  const p = pathname.replace(/\/?$/, '/');
  return href === '' ? p === BASE : p.startsWith(BASE + href);
};

/** 헤더 메뉴: 상황별 카테고리 5개(src/lib/categories.ts) + 공통 메뉴 3개 (2026-12-09 개편) */
export const MAIN_NAV = [
  { href: 'apt/', label: '아파트' },
  { href: 'apply/', label: '청약' },
  { href: 'redev/', label: '재건축·재개발' },
  { href: 'jeonse/', label: '전세' },
  { href: 'refi/', label: '갈아타기' },
  { href: 'rates/', label: '금리비교' },
  { href: 'tools/', label: '계산기' },
  { href: 'guide/', label: '가이드' },
  { href: 'tips/', label: '금리 꿀팁' },   // 2026-12-13 커뮤니티 개편: 메뉴 맨 끝(설계안 1번)
] as const;
/** 상황별 카테고리 메뉴 개수(헤더에서 공통 메뉴와 구분선으로 나눈다) */
export const CAT_NAV_COUNT = 5;

/** 모바일 하단 탭바 (GUIDE 7-2) */
export const TAB_NAV = [
  { href: '', label: '홈', icon: 'home' },
  { href: 'rates/', label: '금리', icon: 'rate' },
  { href: 'gonggam/', label: '공감', icon: 'heart' },   // 2026-12-13 두 문: 공감 모음
  { href: 'apply/', label: '청약', icon: 'apply' },
  { href: 'tools/', label: '계산기', icon: 'calc' },
  { href: 'consult/', label: '상담', icon: 'chat' },
] as const;
