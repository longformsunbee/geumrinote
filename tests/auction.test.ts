import { describe, it, expect } from 'vitest';
import { auction, auctionRateFor, nearRatio, MIN_SOLD } from '../src/lib/auction';
import { SIDO } from '../src/lib/check';

describe('법원경매 경락률 (시·도별 최근 6개월)', () => {
  it('사이트 시·도 17곳 모두 자료가 있고 기간은 6개월', () => {
    for (const s of SIDO) expect(auction.regions[s.v]?.all?.sold ?? 0).toBeGreaterThan(0);
    const [fy, fm] = auction.period.from.split('-').map(Number);
    const [ty, tm] = auction.period.to.split('-').map(Number);
    expect((ty - fy) * 12 + (tm - fm)).toBe(5);
  });
  it('매각가율 = 매각가 ÷ 감정가', () => {
    const c = auction.regions.seoul.all;
    expect(c.rate).toBeCloseTo((c.price / c.appraisal) * 100, 0);
  });
  it('담보 종류별 분류와 건수 부족 시 상위 분류', () => {
    for (const s of SIDO) for (const ct of ['officetel', 'store', 'land', 'factory', 'lodging', 'kic', 'etc']) {
      const r = auctionRateFor(s.v, ct);
      if (r) { expect(r.sold).toBeGreaterThanOrEqual(MIN_SOLD); expect(r.rate).toBeGreaterThan(0); }
    }
    expect(auctionRateFor('seoul', 'factory')?.label).toBe('상가·오피스텔·근린시설 전체');
    expect(auctionRateFor('nowhere', 'store')).toBeNull();
  });
  it('가까운 구간: 65% 미만 60, 80% 미만 70, 이상 80', () => {
    expect(nearRatio(44.9)).toBe(60);
    expect(nearRatio(69.1)).toBe(70);
    expect(nearRatio(86.3)).toBe(80);
  });
});
