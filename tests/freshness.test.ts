import { describe, it, expect } from 'vitest';
import { freshnessWarnings, consistencyErrors, daysBetween, localToday, type FreshnessInput } from '../src/lib/freshness';
import meta from '../src/data/meta.json';
import bankRates from '../src/data/bank-rates.json';
import indicators from '../src/data/indicators.json';
import policy from '../src/data/policy-loans.json';
import regulation from '../src/data/regulation.json';

const real = { meta, bankRates, indicators, policy, regulation } as FreshnessInput;

const base = (): FreshnessInput => ({
  meta: { checkedAt: '2026-12-03', nextDisclosures: [{ id: 'kfb', name: '은행연합회 공시', date: '2026-12-29' }, { id: 'cofix', name: '코픽스 공시', date: '2026-12-15' }] },
  bankRates: { disclosedAt: '2026-11', nextDisclosure: '2026-12-29' },
  indicators: { checkedAt: '2026-12-03' },
  policy: { checkedAt: '2026-12-04' },
  regulation: { checkedAt: '2026-12-03', stress: { local: { value: 0.75, validUntil: '2026-12-31', note: '지방' }, strict: { value: 3, validUntil: null, note: '수도권' } } },
});

describe('실제 데이터 파일 (빌드마다 확인)', () => {
  it('두 파일의 은행연합회 다음 공시일이 같다', () => expect(consistencyErrors(real)).toEqual([]));
  it('날짜 칸이 모두 YYYY-MM-DD 형식이다', () => {
    const d = /^\d{4}-\d{2}-\d{2}$/;
    for (const v of [meta.checkedAt, bankRates.nextDisclosure, indicators.checkedAt, policy.checkedAt, regulation.checkedAt, ...meta.nextDisclosures.map((n) => n.date)]) expect(v).toMatch(d);
    for (const s of Object.values(regulation.stress)) if (s.validUntil) expect(s.validUntil).toMatch(d);
  });
});

describe('갱신 누락 경고', () => {
  it('공시 예정일 전에는 경고 없음', () => expect(freshnessWarnings(base(), '2026-12-05')).toEqual([]));
  it('예정일 당일까지는 경고 없음, 다음 날부터 경고', () => {
    expect(freshnessWarnings(base(), '2026-12-15')).toEqual([]);
    const w = freshnessWarnings(base(), '2026-12-16');
    expect(w).toHaveLength(1);
    expect(w[0]).toContain('코픽스');
  });
  it('은행연합회 공시일이 지나면 두 파일 모두 경고', () => {
    const w = freshnessWarnings(base(), '2026-12-30');
    expect(w.filter((x) => x.includes('은행연합회') || x.includes('bank-rates'))).toHaveLength(2);
  });
  it('유효기간 지난 규제 값을 알린다', () => {
    const w = freshnessWarnings(base(), '2027-01-01');
    expect(w.some((x) => x.includes('"local"') && x.includes('2026-12-31'))).toBe(true);
    expect(w.some((x) => x.includes('"strict"'))).toBe(false);
  });
  it('오래된 확인일을 알린다 (지표 45일)', () => {
    const d = base();
    d.meta.nextDisclosures = []; d.bankRates.nextDisclosure = '2099-01-01'; d.regulation.stress.local.validUntil = null;
    expect(freshnessWarnings(d, '2027-01-17')).toEqual([]);
    expect(freshnessWarnings(d, '2027-01-18').join()).toContain('indicators.json');
  });
  it('불일치를 잡는다', () => {
    const d = base(); d.bankRates.nextDisclosure = '2027-01-28';
    expect(consistencyErrors(d)).toHaveLength(1);
  });
  it('날짜 도우미', () => {
    expect(daysBetween('2026-12-03', '2027-01-17')).toBe(45);
    expect(localToday(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
