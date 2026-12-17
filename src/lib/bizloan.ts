// 사업자 아파트담보대출 결과 화면: 협력 금융사 기준 예상 한도와 이자(만기일시상환) 계산. 화면과 분리해 테스트한다.
// 출처
// - 새마을금고 기준: 협력 금고 안내 이미지(2026-11-03 기준) "감정가의 최대 80% 이내, 3개월 변동 연 5.3~5.5%, 3~5년, 만기일시상환".
//   방 1개 최우선변제금 공제는 운영자 요청으로 수협·농협과 같게 적용(2026-12-08).
// - 수협·농협 한도 산식과 "금리는 비슷한 수준": 운영자(대출모집 조직 총괄) 안내, 2026-12-08.
// - 최우선변제금(방 1개 공제액): 주택임대차보호법 시행령 제10조·제11조(2023-02-21 시행 기준), 2026-12-08 여러 안내 자료로 대조.
// 이 값들은 협력 금융사 안내 기준 참고값이며, 실제 한도·금리는 금융사 심사(신용·상환능력·현금흐름·자금 용도)로 정해진다.

export type PzRegion = 'seoul' | 'dense' | 'metro' | 'other';

/** 소액임차인 최우선변제금 (방 1개 공제에 쓰는 금액) */
export const PRIORITY: Record<PzRegion, { amount: number; label: string }> = {
  seoul: { amount: 55_000_000, label: '서울' },
  dense: { amount: 48_000_000, label: '과밀억제권역·세종·용인·화성·김포' },
  metro: { amount: 28_000_000, label: '광역시·안산·광주·파주·이천·평택' },
  other: { amount: 25_000_000, label: '그 밖의 지역' },
};
export const PRIORITY_BASIS = '주택임대차보호법 시행령 2023년 2월 21일 시행 기준';

const METRO = ['busan', 'daegu', 'gwangju', 'daejeon', 'ulsan'];

/** 아파트 단지 주소(시군구 + 지번주소)로 경기·인천 최우선변제금 지역을 정한다. 확실하지 않으면 null(화면에서 묻는다). 2026-12-17
   근거: 주택임대차보호법 시행령 제10조·제11조(2023.2.21 시행) 지역 구분 + 수도권정비계획법 시행령 별표1 과밀억제권역
   - 인천: 강화군·옹진군, 서구 대곡·불로·마전·금곡·오류·왕길·당하·원당동, 인천경제자유구역(해제지역 포함), 남동국가산업단지는 과밀억제권역 아님
   - 경기 과밀억제권역: 의정부·구리·남양주(호평·평내·금곡·일패·이패·삼패·가운·수석·지금·도농동)·하남·고양·수원·성남·안양·부천·광명·과천·의왕·군포·시흥(반월특수지역 제외)
   - 시행령: 과밀억제권역 + 세종·용인·화성·김포 = dense / 광역시(과밀·군 제외)·안산·광주·파주·이천·평택 = metro / 그 밖 = other */
const GG_DENSE = ['의정부시', '구리시', '하남시', '고양시', '수원시', '성남시', '안양시', '부천시', '광명시', '과천시', '의왕시', '군포시', '용인시', '화성시', '김포시'];
const GG_METRO = ['안산시', '광주시', '파주시', '이천시', '평택시'];
const GG_OTHER = ['가평군', '동두천시', '안성시', '양주시', '양평군', '여주시', '연천군', '오산시', '포천시'];
const NYJ_DENSE = ['호평동', '평내동', '금곡동', '일패동', '이패동', '삼패동', '가운동', '수석동', '지금동', '도농동'];
const IC_NONDENSE_DONG = ['대곡동', '불로동', '마전동', '금곡동', '오류동', '왕길동', '당하동', '원당동', '송도동', '청라동', '운서동', '중산동'];
export function pzOfAddr(sido: string, sgg: string, addr: string): Exclude<PzRegion, 'seoul'> | null {
  const city = sgg.split(' ')[0];
  const dong = addr.split(' ').find((w, i) => i > 0 && /[동읍면]$/.test(w)) ?? '';
  if (sido === 'incheon') {
    if (city === '강화군' || city === '옹진군') return 'other';
    if (IC_NONDENSE_DONG.includes(dong)) return 'metro';
    // 경제자유구역 경계가 걸친 동(청라 주변 경서·연희, 영종 운남 등)은 묻는다
    if (['경서동', '연희동', '운남동', '운북동', '을왕동', '남북동', '덕교동', '무의동'].includes(dong) || city === '영종구') return null;
    return 'dense';
  }
  if (sido === 'gyeonggi') {
    if (GG_DENSE.includes(city)) return 'dense';
    if (GG_METRO.includes(city)) return 'metro';
    if (GG_OTHER.includes(city)) return 'other';
    if (city === '시흥시') return dong === '정왕동' || dong === '배곧동' ? null : 'dense';   // 반월특수지역 걸침
    if (city === '남양주시') return NYJ_DENSE.includes(dong) ? 'dense' : dong === '다산동' ? null : 'other';
    return null;
  }
  return null;
}

/** 시도(+경기·인천 세부 구분) → 최우선변제금 지역. 경기·인천에서 모르면 공제액이 큰 쪽(과밀억제권역)으로 계산한다. */
export function pzRegion(sido: string, sub?: string): { region: PzRegion; assumed: boolean } {
  if (sido === 'seoul') return { region: 'seoul', assumed: false };
  if (sido === 'sejong') return { region: 'dense', assumed: false };
  if (sido === 'gyeonggi' || sido === 'incheon') {
    if (sub === 'dense' || sub === 'metro' || sub === 'other') return { region: sub, assumed: false };
    return { region: 'dense', assumed: true };
  }
  if (METRO.includes(sido)) return { region: 'metro', assumed: false };
  return { region: 'other', assumed: false };
}

export type BizType = 'ind' | 'corp';
export interface Partner {
  id: string;
  name: string;
  /** 시세 대비 비율(%) */
  ratio: number;
  /** 방 1개 최우선변제금을 빼는지 */
  roomDeduct: boolean;
  /** 화면에 보일 산식 */
  formula: string;
  rateNote: string;
}

/** 사업자 유형별 협력 금융사 한도 기준 */
export function partners(biz: BizType): Partner[] {
  return [
    { id: 'mg', name: 'MG새마을금고', ratio: 80, roomDeduct: true, formula: '시세(감정가)의 80% − 방 1개 최우선변제금', rateNote: '3개월 변동 연 5.3~5.5% (2026년 11월 3일 금고 안내)' },
    biz === 'corp'
      ? { id: 'suhyup', name: 'Sh수협', ratio: 80, roomDeduct: true, formula: '법인: 시세의 80% − 방 1개 최우선변제금', rateNote: '새마을금고와 비슷한 수준' }
      : { id: 'suhyup', name: 'Sh수협', ratio: 85, roomDeduct: true, formula: '개인: 시세의 85% − 방 1개 최우선변제금', rateNote: '새마을금고와 비슷한 수준' },
    { id: 'nh', name: 'NH농협', ratio: 80, roomDeduct: true, formula: '시세의 80% − 방 1개 최우선변제금', rateNote: '새마을금고와 비슷한 수준' },
  ];
}

/** 이자 표에 보여 줄 금리 구간(%, 운영자 요청 2026-12-08) · 대출 기간(년) */
export const BIZ_RATES = [5.5, 5.8, 6.0, 6.2, 6.5] as const;
export const BIZ_YEARS = [3, 5] as const;

export interface PartnerLimit {
  partner: Partner;
  /** 시세 × 비율 (선순위 한도) */
  gross: number;
  /** 방 1개 공제 또는 세입자 보증금 */
  deduct: number;
  deductLabel: string;
  /** 선순위(대환): 기존 담보대출 잔액 · 후순위: 기존 대출 채권최고액 합계 */
  existing: number;
  existingLabel: string;
  /** 새로 받을 수 있는 예상 금액 (0 미만이면 0) */
  available: number;
}

export const floorMan = (v: number) => Math.floor(v / 10_000) * 10_000;

/** 채권최고액을 모를 때 쓰는 비율 (대출 잔액의 120%) */
export const CLAIM_RATIO = 1.2;

/**
 * 선순위(기존 대출 대환): 시세×비율 − 방 1개 − 기존 대출 잔액
 * 후순위(기존 대출 유지): 시세×비율 − 기존 대출 채권최고액 − max(세입자 보증금, 방 1개 최우선변제금)
 */
export function partnerLimits(o: { price: number; existing: number; biz: BizType; region: PzRegion; sub?: { claims: number; deposit: number } }): PartnerLimit[] {
  const room = PRIORITY[o.region].amount;
  return partners(o.biz).map((p) => {
    const gross = floorMan((o.price * p.ratio) / 100);
    if (o.sub) {
      const byDeposit = o.sub.deposit > room;
      const deduct = byDeposit ? o.sub.deposit : room;
      return { partner: p, gross, deduct, deductLabel: byDeposit ? '세입자 보증금' : '방 1개 공제', existing: o.sub.claims, existingLabel: '기존 대출 채권최고액',
        available: Math.max(0, gross - o.sub.claims - deduct) };
    }
    const deduct = p.roomDeduct ? room : 0;
    return { partner: p, gross, deduct, deductLabel: '방 1개 공제', existing: o.existing, existingLabel: '기존 담보대출 (대환)',
      available: Math.max(0, gross - deduct - o.existing) };
  });
}

/** 후순위 계산용: 위저드 답 → 채권최고액 합계(모르면 잔액×120%)와 세입자 보증금 */
export function subInput(a: Record<string, string>): { claims: number; estimated: boolean; deposit: number } {
  const n = Number(a.ln) || 1;
  let claims = 0, estimated = false;
  for (let i = 1; i <= n; i++) {
    const cm = a[`cm${i}`];
    if (cm && cm !== 'unk') claims += Number(cm);
    else {
      estimated = true;
      const bal = n === 1 ? Number(a.mbal) : Number(a[`lb${i}`]) || 0;
      claims += Math.round(bal * CLAIM_RATIO);
    }
  }
  return { claims, estimated, deposit: a.ten === 'y' ? Number(a.tdep) || 0 : 0 };
}

/** 만기일시상환: 매달 이자만 내고 원금은 만기에 한 번에 갚는다 */
export function interestOnly(amount: number, ratePct: number, years: number) {
  const monthly = (amount * ratePct) / 100 / 12;
  return { monthly, total: monthly * 12 * years };
}

/* ---------------- 아파트·주택이 아닌 부동산 담보 (2026-12-09 운영자 안내) ----------------
   - 금융사는 감정가를 기준으로, 지역별 최근 6개월 평균 경락률을 근거로 감정가의 60~80% 안에서 한도를 정한다.
   - 감정가가 없으면 고객이 적은 시세의 90%로 감정가를 추정한다.
   - 호실별(구분) 등기된 집합건물(오피스텔·집합상가·지식산업센터·아파트형공장·생활형숙박시설·오피스 등)은
     상가 소액임차인 최우선변제금 1개를 뺀다. 토지·통상가·통건물·단독 공장·일반 숙박시설은 빼지 않는다.
   - 금리: 부동산 종류·신용등급·사업자 등급에 따라 현재 연 5.5~6.5% 안에서 적용(운영자 안내).
   - 상가 최우선변제금: 상가건물 임대차보호법 시행령 제7조(2014-01-01 시행 금액, 2026-12-09 확인). */
export const OTHER_TYPES: { v: string; label: string; desc?: string }[] = [
  { v: 'officetel', label: '오피스텔', desc: '상업용·주거용' },
  { v: 'store', label: '상가', desc: '아파트단지·주상복합·그 밖의 상가' },
  { v: 'land', label: '토지', desc: '나대지·잡종지·농지·목장용지·임야 등' },
  { v: 'factory', label: '공장·창고', desc: '아파트형공장·공장용지·창고용지 포함' },
  { v: 'lodging', label: '숙박시설', desc: '생활형숙박시설 포함' },
  { v: 'kic', label: '지식산업센터' },
  { v: 'facility', label: '업무·의료·그 밖의 시설', desc: '업무시설·의료시설·종교시설·농업용시설·주유소·사우나 등' },
  { v: 'etc', label: '기타 부동산', desc: '다음 화면에 직접 적어요' },
];

/* 세부 품목 (2026-12-09 운영자 요청): 금융사(농협) 비주거용 부동산 담보 품목 분류를 따른다.
   품목별 담보인정비율은 기관 내부 기준이라 사이트에 싣지 않는다 — 상담 때 기관 기준으로 안내한다. */
export const OTHER_DETAILS: Record<string, { v: string; label: string; desc?: string }[]> = {
  officetel: [{ v: 'ot-biz', label: '상업용 오피스텔', desc: '사무실·업무용으로 쓰는 오피스텔' }, { v: 'ot-home', label: '주거용 오피스텔', desc: '주거용으로 쓰는 오피스텔' }],
  store: [{ v: 'st-apt', label: '아파트단지 상가' }, { v: 'st-mix', label: '주상복합 상가' }, { v: 'st-etc', label: '그 밖의 상가', desc: '근린생활시설·집합상가·통상가 등' }],
  land: [{ v: 'ld-bare', label: '나대지', desc: '건물이 없는 대지' }, { v: 'ld-misc', label: '잡종지' }, { v: 'ld-farm', label: '농지·과수원', desc: '전·답·과수원' },
    { v: 'ld-ranch', label: '목장용지' }, { v: 'ld-forest', label: '임야' }, { v: 'ld-etc', label: '그 밖의 토지' }],
  factory: [{ v: 'fc-factory', label: '공장 (공장용지)', desc: '아파트형공장 포함' }, { v: 'fc-store', label: '창고 (창고용지)' }],
  facility: [{ v: 'fa-office', label: '업무시설', desc: '사무용 건물' }, { v: 'fa-medical', label: '의료시설', desc: '병원·의원 건물' },
    { v: 'fa-relig', label: '종교시설 (종교용지)' }, { v: 'fa-agri', label: '농업용시설', desc: '축사·버섯재배사·온실 등' },
    { v: 'fa-gas', label: '주유소 (주유소용지)' }, { v: 'fa-sauna', label: '사우나' }, { v: 'fa-special', label: '특수부동산', desc: '골프연습장·주차빌딩 등 특수 용도' }],
};
export const ALL_DETAILS = Object.values(OTHER_DETAILS).flat();
/** 그 종류에 고를 세부 품목이 있는지 */
export const hasDetail = (ct: string) => (OTHER_DETAILS[ct]?.length ?? 0) > 1;
/** 세부 품목이 그 종류에 속할 때만 그 이름 */
export const detailLabel = (ct: string, cd?: string) => OTHER_DETAILS[ct]?.find((d) => d.v === cd)?.label ?? '';

/** 등기 형태(호실별/통건물)를 물어야 하는 종류 */
export const REG_ASK = ['store', 'factory', 'lodging', 'facility', 'etc'];
export const otherTypeLabel = (ct: string, cte?: string, cd?: string) =>
  ct === 'etc' && cte ? cte : detailLabel(ct, cd) || (OTHER_TYPES.find((t) => t.v === ct)?.label ?? '');

/** 최우선변제금 1개를 빼는지: 오피스텔·지식산업센터는 집합건물, 토지는 빼지 않음, 나머지는 등기 형태(모르면 뺌) */
export function unitDeduct(ct: string, reg?: string): boolean {
  if (ct === 'officetel' || ct === 'kic') return true;
  if (ct === 'land') return false;
  return reg !== 'whole';
}

export type CzRegion = 'seoul' | 'dense' | 'metro' | 'other';
export const COMMERCIAL_PRIORITY: Record<CzRegion, { amount: number; label: string }> = {
  seoul: { amount: 22_000_000, label: '서울' },
  dense: { amount: 19_000_000, label: '과밀억제권역(서울 제외)' },
  metro: { amount: 13_000_000, label: '광역시(군 지역 제외)·안산·용인·김포·광주' },
  other: { amount: 10_000_000, label: '그 밖의 지역' },
};
export const COMMERCIAL_BASIS = '상가건물 임대차보호법 시행령 제7조 기준';

/** 시도(+경기 czg, 인천 pzi 세부 구분) → 상가 최우선변제금 지역. 모르면 공제액이 큰 쪽(과밀억제권역)으로 */
export function czRegion(sido: string, sub?: string): { region: CzRegion; assumed: boolean } {
  if (sido === 'seoul') return { region: 'seoul', assumed: false };
  if (sido === 'gyeonggi' || sido === 'incheon') {
    if (sub === 'dense' || sub === 'metro' || sub === 'other') return { region: sub, assumed: false };
    return { region: 'dense', assumed: true };
  }
  if (METRO.includes(sido)) return { region: 'metro', assumed: false };
  return { region: 'other', assumed: false };
}

/** 감정가를 모르면 시세의 90%로 추정 */
export const APPRAISAL_EST = 0.9;
export function appraisalBasis(mv: number, ap?: string): { value: number; estimated: boolean } {
  if (ap && ap !== 'none' && Number(ap) > 0) return { value: Number(ap), estimated: false };
  return { value: floorMan(mv * APPRAISAL_EST), estimated: true };
}

/** 감정가 대비 한도 비율(%) 구간과 이자 표 금리 구간 */
export const OTHER_RATIOS = [60, 70, 80] as const;
export const OTHER_RATES = [5.5, 5.8, 6.0, 6.2, 6.5, 6.8] as const;
export const OTHER_RATE_RANGE = '연 5.5~6.5%';

export interface OtherLimit { ratio: number; gross: number; existing: number; deduct: number; available: number }
/** 감정가 × 비율 − 기존 대출(대환: 잔액, 후순위: 채권최고액) − 최우선변제금 1개(집합건물만) */
export function otherLimits(o: { basis: number; existing: number; deduct: number }): OtherLimit[] {
  return OTHER_RATIOS.map((ratio) => {
    const gross = floorMan((o.basis * ratio) / 100);
    return { ratio, gross, existing: o.existing, deduct: o.deduct, available: Math.max(0, gross - o.existing - o.deduct) };
  });
}
