// 운영 정보 (푸터·운영 정보·개인정보처리방침 공용).
// 출처: 드라이브 "회사운영관련/뱅크아파트공인" 사업자등록증(2018.12.24)·중개사무소 등록증·통신판매업신고증,
// 브이월드 부동산중개업 조회(2026-12-04, 영업 중) 대조. 대출모집인 등록번호는 확정 전 → 지어내지 않음.
export const BUSINESS = [
  { k: '상호', v: '뱅크아파트공인중개사사무소' },
  { k: '대표자', v: '장선영' },
  { k: '사업자등록번호', v: '122-35-25716', num: true },
  { k: '중개사무소 등록번호', v: '가3360-6784', num: true },
  { k: '통신판매업 신고', v: '제2016-인천부평-0843호', num: true },
  { k: '주소', v: '인천광역시 부평구 부평대로 144, 305호 (부평동, 신한타워)' },
] as const;

import { CONTACT_PHONE } from './consult';
export { CONTACT_PHONE };
export const PRIVACY_OFFICER = { name: '장선영', role: '대표', phone: CONTACT_PHONE };
