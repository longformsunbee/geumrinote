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

/** 받은 달은 1980년 1월부터 이번 달(한국 기준)까지. 해가 바뀌면 고를 수 있는 해·달이 저절로 늘어난다. */
export const RECEIVED_FIRST_YEAR = 1980;
const kstNow = (now: Date) => { const k = new Date(now.getTime() + 9 * 3600_000); return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1 }; };

/** 고를 수 있는 해: 올해부터 1980년까지(최근 해가 위) */
export function receivedYears(now = new Date()): number[] {
  const { y } = kstNow(now);
  return Array.from({ length: y - RECEIVED_FIRST_YEAR + 1 }, (_, i) => y - i);
}

/** 그해에 고를 수 있는 달: 올해는 이번 달까지, 지난해는 1~12월 */
export function receivedMonthsOf(year: number, now = new Date()): number[] {
  const { y, m } = kstNow(now);
  if (year < RECEIVED_FIRST_YEAR || year > y) return [];
  return Array.from({ length: year === y ? m : 12 }, (_, i) => i + 1);
}

/** 2026, 3 → '2026-03-01' */
export const monthValue = (year: number, month: number): string => `${year}-${String(month).padStart(2, '0')}-01`;

/** '2026-03-01' 이 고를 수 있는 달인지 */
export function isReceivedMonth(v: string | undefined, now = new Date()): boolean {
  const m = /^(\d{4})-(\d{2})-01$/.exec(v ?? '');
  return !!m && receivedMonthsOf(Number(m[1]), now).includes(Number(m[2]));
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
  if (!isReceivedMonth(x.month, now)) e.push(`받은 달은 ${RECEIVED_FIRST_YEAR}년 1월부터 이번 달 사이에서 골라 주세요.`);
  return e;
}
