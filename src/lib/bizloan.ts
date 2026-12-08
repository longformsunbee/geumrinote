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

const floorMan = (v: number) => Math.floor(v / 10_000) * 10_000;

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
