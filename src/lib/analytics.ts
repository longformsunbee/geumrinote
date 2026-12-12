// 방문 통계 (2026-12-12 사용자 요청). 아이디를 넣은 도구만 페이지에 붙고, 개인정보처리방침 7번 문구도 그 도구 기준으로 바뀐다.
// 아이디가 비어 있으면 아무 스크립트도 넣지 않는다(지금 상태). 신청폼 입력값(이름·연락처·이메일)은 보내지 않는다.
/** 네이버 애널리틱스 사이트 아이디 (analytics.naver.com → 사이트 등록 후 발급, 예: 'a1b2c3d4e5f6') */
export const NAVER_WA_ID = '';
/** Google 애널리틱스 4 측정 ID (예: 'G-XXXXXXXXXX') */
export const GA4_ID = '';

export const ANALYTICS = [
  ...(NAVER_WA_ID ? [{ name: '네이버 애널리틱스', org: '네이버(주)', abroad: false, optout: 'https://analytics.naver.com' }] : []),
  ...(GA4_ID ? [{ name: 'Google 애널리틱스', org: 'Google LLC', abroad: true, optout: 'https://tools.google.com/dlpage/gaoptout?hl=ko' }] : []),
];
