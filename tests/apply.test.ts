import { describe, it, expect } from 'vitest';
import { applyWeek, typeLimit, areaOf, dayLabel, pyeong } from '../src/lib/apply';
import reg from '../src/data/regulation.json';

describe('이번 주 청약 단지', () => {
  it('데이터가 비어 있지 않고 주택형마다 분양가가 있다', () => {
    expect(applyWeek.complexes.length).toBeGreaterThan(0);
    for (const c of applyWeek.complexes) {
      expect(c.types.length).toBeGreaterThan(0);
      for (const t of c.types) expect(t.price).toBeGreaterThan(100_000_000);
      expect(c.noticeUrl).toMatch(/^https:\/\//);
    }
  });
  it('수도권 비규제 무주택: LTV 70%와 6억 한도 중 작은 값', () => {
    const c = { zone: 'non' as const, sido: 'incheon' };
    expect(areaOf(c)).toBe('cap');
    const r = typeLimit(reg, c, 888_000_000, 'none', '2026-12-08');
    expect(r.ltv).toBe(70);
    expect(r.limit).toBe(600_000_000);
    expect(r.self).toBe(288_000_000);
    const s = typeLimit(reg, c, 443_000_000, 'none', '2026-12-08');
    expect(s.limit).toBe(310_000_000);
  });
  it('지방 비규제 생애최초: LTV 80%, 가격별 한도 없음', () => {
    const r = typeLimit(reg, { zone: 'non', sido: 'busan' }, 970_000_000, 'first', '2026-12-08');
    expect(r.ltv).toBe(80);
    expect(r.cap).toBeNull();
    expect(r.limit).toBe(776_000_000);
  });
  it('날짜·면적 표시', () => {
    expect(dayLabel('2026-12-07~2026-12-08')).toBe('12.07(월) ~ 12.08(화)');
    expect(pyeong(84.89)).toBe(25.7);
  });
});
