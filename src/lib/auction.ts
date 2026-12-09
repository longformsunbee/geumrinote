// 법원경매 용도별 매각가율(경락률) — 사업자금(아파트·주택이 아닌 부동산) 결과 화면에 쓴다.
// 자료: scripts/fetch-auction-rates.py 가 매일 받아 두는 src/data/auction-rates.json (시·도별 최근 6개월).
import data from '../data/auction-rates.json';

interface Cat { n: number; sold: number; appraisal: number; price: number; rate: number | null }
interface AuctionData { checkedAt: string; source: string; period: { from: string; to: string }; basisDate: string; regions: Record<string, Record<string, Cat>> }
export const auction = data as AuctionData;

/** 매각 건수가 이보다 적으면 숫자가 크게 흔들려 상위 분류를 쓴다 */
export const MIN_SOLD = 20;

const LABEL: Record<string, string> = {
  officetel: '오피스텔', store: '상가', land: '토지(대지·임야·전답)', commercial: '상가·오피스텔·근린시설 전체', all: '전체 부동산',
};
/** 담보 종류 → 법원 통계 분류. 법원 통계엔 공장·숙박시설·지식산업센터가 따로 없어 상가·오피스텔·근린시설 전체로 본다 */
const PRIMARY: Record<string, string> = { officetel: 'officetel', store: 'store', land: 'land' };
const FALLBACK: Record<string, string> = { land: 'all' };

export interface AuctionRate { rate: number; sold: number; label: string; fallback: boolean; period: string }

export function auctionRateFor(sido: string, ct: string): AuctionRate | null {
  const region = auction.regions[sido];
  if (!region) return null;
  const want = PRIMARY[ct] ?? 'commercial';
  const order = [want, FALLBACK[ct] ?? (want === 'commercial' ? 'all' : 'commercial')];
  for (const [i, key] of order.entries()) {
    const c = region[key];
    if (c && c.rate !== null && c.sold >= MIN_SOLD) {
      return { rate: c.rate, sold: c.sold, label: LABEL[key], fallback: i > 0, period: `${auction.period.from.replace('-', '.')}~${auction.period.to.replace('-', '.')}` };
    }
  }
  return null;
}

/** 경락률로 본 가까운 한도 비율 구간(대략적인 참고): 65% 미만 → 60%, 80% 미만 → 70%, 그 이상 → 80% */
export function nearRatio(rate: number): 60 | 70 | 80 {
  return rate < 65 ? 60 : rate < 80 ? 70 : 80;
}
