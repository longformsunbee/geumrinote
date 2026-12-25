import { describe, expect, it } from 'vitest';
import regJson from '../src/data/regulation.json';
import { balanceBasis, balanceRule, parseDateText, type BalRegion } from '../src/lib/balance';
import { calcLimit, limitRule, type Holding, type Regulation, type Sector } from '../src/lib/calc';

const reg = regJson as Regulation, b = regJson.balance, today = '2026-12-25';
const rule = (basis: string, region: BalRegion = 'seoul', holding: Holding = 'none', sector: Sector = 'bank', price = 12e8) =>
  balanceRule(reg, b, { region, holding, sector, price, basis }, today);

describe('신축 잔금대출 기준일', () => {
  it('일반분양·조합원은 공고일(인가일), 전매는 거래신고일', () => {
    expect(balanceBasis(b, 'ann', '2025-05-10', '2026-01-05', today)).toEqual({ ok: true, date: '2025-05-10', by: 'ann' });
    expect(balanceBasis(b, 'member', '2024-05-10', '', today)).toEqual({ ok: true, date: '2024-05-10', by: 'ann' });
    expect(balanceBasis(b, 'resale', '2025-05-10', '2026-01-05', today)).toEqual({ ok: true, date: '2026-01-05', by: 'resale' });
    expect(balanceBasis(b, 'resale', '2022-05-10', '2025-01-05', today).ok).toBe(true);
  });
  it('입주권을 산 사람도 거래신고일, 문구는 관리처분인가일', () => {
    expect(balanceBasis(b, 'mresale', '2024-05-10', '2025-08-01', today)).toEqual({ ok: true, date: '2025-08-01', by: 'resale' });
    expect(balanceBasis(b, 'mresale', '', '', today)).toMatchObject({ ok: false, msg: '관리처분인가일을 넣어 주세요.' });
  });
  it('2023.1.5보다 앞선 기준일도 계산한다', () => {
    expect(balanceBasis(b, 'member', '2021-03-02', '', today)).toEqual({ ok: true, date: '2021-03-02', by: 'ann' });
  });
  it('날짜 직접 입력', () => {
    for (const s of ['20250510', '2025.5.10', '2025-05-10', ' 2025년 5월 10일 ', '2025. 05. 10.']) expect(parseDateText(s)).toBe('2025-05-10');
    for (const s of ['', '2025', '202505', '20250231', '2025.13.1', '25.5.10']) expect(parseDateText(s)).toBeNull();
  });
  it('빈 날짜·미래·순서 뒤바뀜·2010년 이전은 계산하지 않는다', () => {
    for (const a of [['ann', '', ''], ['ann', '2027-01-01', ''], ['resale', '2025-05-10', ''], ['resale', '2025-05-10', '2025-05-09'], ['resale', '2025-05-10', '2027-01-01'], ['ann', '2009-12-31', '']] as const)
      expect(balanceBasis(b, a[0], a[1], a[2], today).ok).toBe(false);
  });
});

describe('2023년보다 앞선 기준일', () => {
  const inc = (d: string, r: BalRegion, price: number, h: Holding = 'none') => rule(d, r, h, 'bank', price).income;
  it('소득 기준: 2022.1.3부터 DSR, 그 전은 비싼 규제지역 주택만', () => {
    expect(['2022-01-02', '2022-01-03'].map((d) => inc(d, 'seoul', 5e8))).toEqual(['none', 'dsr']);
    expect(['2021-06-30', '2021-07-01'].map((d) => inc(d, 'seoul', 8e8))).toEqual(['none', 'dsr']);
    expect(inc('2021-07-01', 'seoul', 6e8)).toBe('none');
    expect(['2019-12-22', '2019-12-23'].map((d) => inc(d, 'seoul', 10e8))).toEqual(['none', 'dsr']);
    expect(inc('2021-03-02', 'seoul', 9e8)).toBe('none');
    expect(rule('2021-08-01', 'loc', 'none', 'bank', 7e8).incomeNote).toContain('은행에 확인');
    expect(rule('2021-08-01', 'seoul', 'none', 'bank', 7e8).incomeNote).not.toContain('은행에 확인');
  });
  it('강남·서초·송파·용산은 DSR 대상이 아니면 DTI 40%(생애최초 60%)', () => {
    expect(rule('2021-03-02', 'g4', 'none', 'bank', 8e8)).toMatchObject({ income: 'dti', dsr: 40, ltv: 50, stress: 0 });
    expect(rule('2021-03-02', 'g4', 'first', 'nonBank', 7e8)).toMatchObject({ income: 'dti', dsr: 60, ltv: 80 });
  });
  it('LTV는 그 뒤 완화된 규정: 서울 그 외 70%, 생애최초 80%, 다주택 60%(강남 4구 30%)', () => {
    expect(['none', 'first', 'cond', 'one', 'multi'].map((h) => rule('2020-05-01', 'seoul', h as Holding, 'bank', 7e8).ltv)).toEqual([70, 80, 70, 60, 60]);
    expect(rule('2020-05-01', 'g4', 'multi').ltv).toBe(30);
    expect(rule('2020-05-01', 'seoul').why).toContain('풀린 뒤');
    expect(rule('2020-05-01', 'seoul')).toMatchObject({ cap: null, maxYears: null });
  });
  it('DSR 대상이 아니면 소득과 관계없이 LTV 한도', () => {
    const r = calcLimit(rule('2021-03-02', 'cap', 'none', 'bank', 6e8), { price: 6e8, income: 3e7, existingAnnual: 0, ratePct: 5, years: 30 });
    expect(r).toMatchObject({ ok: true, binding: 'LTV', limit: 4.2e8 });
  });
});

describe('날짜별 규정', () => {
  it('스트레스 금리는 단계 마지막 날까지 종전 값', () => {
    const s = (d: string, r: BalRegion = 'seoul', sec: Sector = 'bank') => rule(d, r, 'none', sec).stress;
    expect(['2024-02-25', '2024-02-26', '2024-08-31', '2024-09-01', '2025-06-30', '2025-07-01', '2025-10-15', '2025-10-16'].map((d) => s(d))).toEqual([0, 0.38, 0.38, 1.2, 1.2, 1.5, 1.5, 3]);
    expect(['2024-02-25', '2024-08-31', '2025-06-30', '2025-10-15', '2025-10-16'].map((d) => s(d, 'loc'))).toEqual([0, 0.38, 0.75, 0.75, 0.75]);
    expect(['2024-08-31', '2025-06-30', '2025-10-15'].map((d) => s(d, 'seoul', 'nonBank'))).toEqual([0, 0.75, 1.5]);
  });
  it('총액 한도: 없음 → 6억 → 집값별, 만기 30년은 2025.6.28부터', () => {
    expect(['2025-06-27', '2025-06-28', '2025-10-15', '2025-10-16'].map((d) => rule(d, 'cap', 'none', 'bank', 20e8).cap)).toEqual([null, 6e8, 6e8, 4e8]);
    expect(rule('2025-06-27').maxYears).toBeNull();
    expect(rule('2025-06-28').maxYears).toBe(30);
    expect(rule('2025-07-10', 'loc').cap).toBeNull();
  });
  it('LTV: 규제지역 지정일과 50→40% 시행일을 따른다', () => {
    expect([rule('2025-10-15').ltv, rule('2025-10-16').ltv]).toEqual([70, 40]);
    expect([rule('2026-06-30', 'new26').ltv, rule('2026-07-01', 'new26').ltv]).toEqual([70, 40]);
    expect([rule('2025-09-07', 'g4').ltv, rule('2025-09-08', 'g4').ltv]).toEqual([50, 40]);
    expect(rule('2024-05-01', 'cap').ltv).toBe(70);
  });
  it('생애최초: 2025.6.27까지 80%(6억), 일반 LTV가 더 크면 일반 LTV', () => {
    expect(rule('2025-06-27', 'seoul', 'first', 'bank', 6e8)).toMatchObject({ ltv: 80, cap: 6e8 });
    expect(rule('2025-06-27', 'seoul', 'first', 'bank', 12e8)).toMatchObject({ ltv: 70, cap: null });
    expect(rule('2025-06-28', 'seoul', 'first', 'bank', 6e8)).toMatchObject({ ltv: 70, cap: 6e8 });
  });
  it('1주택 유지·다주택: 2025.6.27까지 규제 30%·그 밖 60%, 그 뒤 수도권·규제 0%, 지방 60%', () => {
    for (const h of ['one', 'multi'] as const) {
      expect(['2025-06-27', '2025-06-28'].map((d) => rule(d, 'g4', h).ltv)).toEqual([30, 0]);
      expect(['2025-06-27', '2025-06-28'].map((d) => rule(d, 'seoul', h).ltv)).toEqual([60, 0]);
      expect(['2025-06-27', '2025-06-28'].map((d) => rule(d, 'cap', h).ltv)).toEqual([60, 0]);
      expect(['2024-01-10', '2025-06-28', '2026-12-01'].map((d) => rule(d, 'loc', h).ltv)).toEqual([60, 60, 60]);
      expect(rule('2025-06-27', 'g4', h)).toMatchObject({ cap: null, maxYears: null });
    }
  });
  it('1주택 처분조건: 무주택과 같은 LTV, 처분 기한은 시기·지역별로 다르다', () => {
    for (const r of ['g4', 'seoul', 'new26', 'cap', 'loc'] as const) for (const d of ['2024-05-01', '2025-08-01', '2025-12-01', '2026-12-01'])
      expect([rule(d, r, 'cond').ltv, rule(d, r, 'cond').cap]).toEqual([rule(d, r, 'none').ltv, rule(d, r, 'none').cap]);
    expect(rule('2025-06-27', 'g4', 'cond').why).toContain('2년 안에');
    for (const r of ['g4', 'seoul', 'cap'] as const) expect(rule('2025-08-01', r, 'cond').why).toContain('6개월 안에');
    expect(rule('2026-12-01', 'loc', 'cond').why).toContain('계약금');
  });
  it('오늘 기준일이면 지금 규정과 같다', () => {
    for (const [r, zone, area] of [['g4', 'reg', 'cap'], ['seoul', 'reg', 'cap'], ['new26', 'reg', 'cap'], ['cap', 'non', 'cap'], ['loc', 'non', 'loc']] as const)
      for (const h of ['none', 'first', 'cond', 'one', 'multi'] as const)
        expect(balanceRule(reg, b, { region: r, holding: h, sector: 'bank', price: 12e8, basis: today }, today)).toMatchObject(limitRule(reg, { zone, area, holding: h, sector: 'bank', price: 12e8 }, today));
  });
  it('보고한 예시: 12억·소득 1.2억·4.95%·30년', () => {
    const f = (d: string) => { const r = calcLimit(rule(d), { price: 12e8, income: 1.2e8, existingAnnual: 0, ratePct: 4.95, years: 30 }); return r.ok ? Math.round(r.limit / 1e4) : 0; };
    expect([f('2025-05-10'), f('2025-11-10')]).toEqual([65657, 48000]);
  });
});
