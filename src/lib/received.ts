// '나도 이 금리 받았어요' 익명 공유 (2026-12-13, 공감 아이디어 4번). DB: supabase/rate_received.sql
// 대표님 결정: 카카오 로그인한 사람만 남긴다. 사이트에는 상품·은행별로 5개 이상일 때 '가운데 절반 범위'만 보인다.

/** 범위는 이만큼 모여야 보인다(DB rate_received_ranges 의 having count(*) >= 5 와 같아야 한다) */
export const RECEIVED_SHOW_MIN = 5;
/** 사이트에 연 날. 개인정보처리방침 변경 내역에 쓴다. 열기 전에는 ''. */
export const RECEIVED_OPEN_DATE: string = '2026-12-13';
/** 화면에 그릴지: 연 날이 정해졌거나 내 컴퓨터 미리보기(dev)일 때만. 실수로 먼저 올라가지 않게 */
export const RECEIVED_LIVE = RECEIVED_OPEN_DATE !== '' || import.meta.env.DEV;

/** 금리비교 표의 상품 key 와 같다 */
export const RECEIVED_PRODUCTS = [
  { v: 'mortgage', label: '주택담보대출', min: 1.5, max: 12 },
  { v: 'jeonse', label: '전세자금대출', min: 1.5, max: 12 },
  { v: 'credit', label: '일반신용대출', min: 3, max: 20 },
] as const;
export type ReceivedProduct = (typeof RECEIVED_PRODUCTS)[number]['v'];
export const RECEIVED_MAX_PER_USER = 10;

export interface ReceivedRange { product: string; bank: string; n: number; lo: number; hi: number }

/** 4.2, 4.4, 12 → '4.20~4.40%' (같으면 '4.20%') */
export const rangeLabel = (lo: number, hi: number): string =>
  Number(lo).toFixed(2) === Number(hi).toFixed(2) ? `${Number(lo).toFixed(2)}%` : `${Number(lo).toFixed(2)}~${Number(hi).toFixed(2)}%`;

/** 받은 달 고르기: 이번 달부터 11달 전까지(한국 기준) [{v:'2026-12-01', label:'2026년 12월'}] */
export function receivedMonths(now = new Date()): { v: string; label: string }[] {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() - i, 1));
    return { v: d.toISOString().slice(0, 10), label: `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월` };
  });
}

/** 화면 검사(DB 도 같은 검사를 한다). 문제가 없으면 [] */
export function checkReceived(x: { product?: string; bank?: string; rate?: string; month?: string }, banks: string[], now = new Date()): string[] {
  const e: string[] = [];
  const p = RECEIVED_PRODUCTS.find((k) => k.v === x.product);
  if (!p) e.push('상품을 골라 주세요.');
  if (!x.bank || !banks.includes(x.bank)) e.push('은행을 골라 주세요.');
  const r = Number(x.rate);
  if (!x.rate || !/^\d{1,2}(\.\d{1,2})?$/.test(x.rate.trim()) || !Number.isFinite(r)) e.push('받은 금리를 숫자로 적어 주세요. 예: 4.25');
  else if (p && (r < p.min || r > p.max)) e.push(`${p.label} 금리는 ${p.min}~${p.max}% 안에서 적어 주세요.`);
  if (!receivedMonths(now).some((m) => m.v === x.month)) e.push('받은 달은 최근 12개월 안에서 골라 주세요.');
  return e;
}
