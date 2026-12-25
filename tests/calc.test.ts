// GUIDE 11-10 검증용 정답값(T1~T8) + 옛 사이트(legacy) 한도·갈아타기 계산과 결과 일치 확인
import { describe, it, expect } from 'vitest';
import {
  pmt, schedule, principalFromPayment, prepayFee, shortTermCost, refinance,
  limitRule, calcLimit, manwon, koreanAmount, type Regulation, type Zone, type Area, type Holding, type Sector,
} from '../src/lib/calc';
import regJson from '../src/data/regulation.json';

const reg = regJson as Regulation;
const r0 = (v: number) => Math.round(v);

describe('GUIDE 11-10 정답값', () => {
  it('T1 1억 3.5% 360개월 원리금균등', () => {
    const s = schedule(1e8, 3.5, 360, 'eq');
    expect(r0(s.first)).toBe(449_045);
    expect(r0(s.total)).toBe(161_656_088);
  });
  it('T2 3억 4.95% 360개월 원리금균등', () => {
    const s = schedule(3e8, 4.95, 360, 'eq');
    expect(r0(s.first)).toBe(1_601_310);
    expect(r0(s.totalInterest)).toBe(276_471_598);
    expect(manwon(s.totalInterest)).toBe('2억 7,647만원');
  });
  it('T3 5억 8,450만 5.1% 360개월', () => {
    expect(r0(pmt(584_500_000, 5.1, 360))).toBe(3_173_541);
  });
  it('T4 T3에 12개월 거치 → 348개월 분할', () => {
    const s = schedule(584_500_000, 5.1, 360, 'eq', 12);
    expect(r0(s.graceMonthly!)).toBe(2_484_125);
    expect(r0(s.first)).toBe(3_220_201);
  });
  it('T5 2개월 후 전액상환, 0.4%, 연 10% 면제, 3년 기준', () => {
    const c = shortTermCost(584_500_000, 5.1, 2, { feeRatePct: 0.4, periodMonths: 36, exemption: 'annual10' });
    expect(r0(c.interest)).toBe(4_968_250);
    expect(r0(c.fee)).toBe(1_987_300);
    expect(c.totalRounded).toBe(6_955_600);
  });
  it('T6 2개월 후 전액상환, 1.0%, 3년 이내 50% 면제', () => {
    const c = shortTermCost(584_500_000, 5.3, 2, { feeRatePct: 1.0, periodMonths: 36, exemption: 'half' });
    expect(r0(c.total)).toBe(7_923_222);
    expect(c.totalRounded).toBe(7_923_200);
  });
  it('T7 3억 4.95% 360개월 원금균등', () => {
    const s = schedule(3e8, 4.95, 360, 'pr');
    expect(r0(s.first)).toBe(2_070_833);
    expect(r0(s.last)).toBe(836_771);
    expect(manwon(s.totalInterest)).toBe('2억 2,337만원');
  });
  it('T8 3억 4.95% 360개월 만기일시', () => {
    const s = schedule(3e8, 4.95, 360, 'bl');
    expect(r0(s.first)).toBe(1_237_500);
    expect(r0(s.last)).toBe(301_237_500);
  });
});

describe('보조 함수', () => {
  it('역산은 pmt의 역함수', () => {
    const P = 412_345_678;
    expect(principalFromPayment(pmt(P, 4.2, 360), 4.2, 360)).toBeCloseTo(P, 2);
  });
  it('연도별 잔액: 0년~30년 31개, 마지막 0', () => {
    const s = schedule(3e8, 4.95, 360, 'eq');
    expect(s.yearBalances).toHaveLength(31);
    expect(s.yearBalances[0]).toBe(3e8);
    expect(s.yearBalances[30]).toBeCloseTo(0, 2);
  });
  it('수수료 기간이 지나면 0', () => {
    expect(prepayFee({ amount: 1e8, feeRatePct: 1.2, elapsedMonths: 36, periodMonths: 36, exemption: 'none' })).toBe(0);
  });
  it('한글 금액 미리보기', () => {
    expect(koreanAmount(584_500_000)).toBe('5억 8,450만원');
    expect(koreanAmount(300_000_000)).toBe('3억원');
    expect(koreanAmount(150_000)).toBe('15만원');
    expect(koreanAmount(1_234_567_890)).toBe('12억 3,456만 7,890원');
    expect(koreanAmount(0)).toBe('0원');
  });
});

/* ---- legacy/index.html 의 계산을 그대로 옮긴 기준 구현 (결과 동일성 확인용) ---- */
const legacyPmt = (P: number, ry: number, n: number) => { const r = ry / 1200; return r ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n; };
function legacyLimit(z: Zone, a: Area, h: Holding, b: Sector, price: number, inc: number, debt: number, R: number, yIn: number) {
  const regd = z === 'reg', strict = regd || a === 'cap';
  let ltv: number;
  if (h === 'none' || h === 'cond') ltv = regd ? 40 : 70;
  else if (h === 'first') ltv = strict ? 70 : 80;
  else ltv = strict ? 0 : 60;
  let cap = Infinity;
  // 옛 사이트에 없던 규정: 지방 생애최초 80%는 최대 6억원, 일반 70%가 더 크면 70% (은행업감독규정 별표6)
  if (h === 'first' && !strict) { if (price * 0.7 > 6e8) ltv = 70; else cap = 6e8; }
  if (strict && ltv > 0) cap = price <= 15e8 ? 6e8 : price <= 25e8 ? 4e8 : 2e8;
  const dsr = b === 'bank' ? 40 : 50, st = strict ? 3 : 0.75, maxY = strict ? 30 : null;
  const y = maxY ? Math.min(yIn, maxY) : yIn, n = Math.round(y * 12);
  const ltvAmt = price * ltv / 100, byLtv = Math.min(ltvAmt, cap), room = inc * dsr / 100 - debt, f = legacyPmt(1, R + st, n) * 12;
  const byDsr = room > 0 ? room / f : 0, lim = Math.max(0, Math.min(byLtv, byDsr));
  const bind = ltv === 0 ? 'LTV' : byLtv <= byDsr ? (ltvAmt > cap ? '주택가격별 한도' : 'LTV') : 'DSR';
  return { ltv, dsr, st, lim, byLtv, byDsr, bind };
}

describe('한도: 옛 사이트와 결과 동일', () => {
  const zones: Zone[] = ['reg', 'non'], areas: Area[] = ['cap', 'loc'];
  const holds: Holding[] = ['none', 'first', 'cond', 'one', 'multi'], secs: Sector[] = ['bank', 'nonBank'];
  const prices = [3e8, 6e8, 15e8, 20e8, 30e8], incomes = [3e7, 7e7, 15e7], years = [20, 30, 40];
  const today = '2026-12-04';
  let count = 0;
  it('모든 조합(1,800개)', () => {
    for (const z of zones) for (const a of areas) for (const h of holds) for (const s of secs)
      for (const p of prices) for (const inc of incomes) for (const y of years) {
        const L = legacyLimit(z, a, h, s, p, inc, 5e6, 4.95, y);
        const rule = limitRule(reg, { zone: z, area: a, holding: h, sector: s, price: p }, today);
        const N = calcLimit(rule, { price: p, income: inc, existingAnnual: 5e6, ratePct: 4.95, years: y });
        expect(N.ok).toBe(true);
        if (!N.ok) return;
        expect([rule.ltv, rule.dsr, rule.stress]).toEqual([L.ltv, L.dsr, L.st]);
        expect(N.limit).toBeCloseTo(L.lim, 4);
        expect(N.byLtv).toBeCloseTo(L.byLtv, 4);
        expect(N.byDsr).toBeCloseTo(L.byDsr, 4);
        expect(N.binding).toBe(L.bind);
        count++;
      }
    expect(count).toBe(1800);
  });
  it('지방 생애최초: 7.5억까지 80%, 그 위는 6억, 70%가 6억을 넘으면 70%', () => {
    const f = (price: number, value = price) => {
      const rule = limitRule(reg, { zone: 'non', area: 'loc', holding: 'first', sector: 'bank', price, value }, today);
      const r = calcLimit(rule, { price: value, income: 10e8, existingAnnual: 0, ratePct: 4, years: 30 });
      return r.ok ? [Math.round(r.limit), r.binding] : [];
    };
    expect([7e8, 7.5e8, 8e8, 9e8, 10e8].map((p) => f(p))).toEqual([[5.6e8, 'LTV'], [6e8, 'LTV'], [6e8, '총액 한도'], [6.3e8, 'LTV'], [7e8, 'LTV']]);
    expect(f(10e8, 7e8)).toEqual([5.6e8, 'LTV']); // 시세 10억, 매매가 7억 → 매매가 기준
  });
  it('지방 스트레스 금리는 2027-06-30 이후 "확인 중" → 계산 안 함', () => {
    const rule = limitRule(reg, { zone: 'non', area: 'loc', holding: 'none', sector: 'bank', price: 3e8 }, '2027-07-01');
    expect(rule.stress).toBeNull();
    const N = calcLimit(rule, { price: 3e8, income: 5e7, existingAnnual: 0, ratePct: 4.5, years: 30 });
    expect(N.ok).toBe(false);
    if (!N.ok) expect(N.missing).toContain('스트레스 금리');
  });
  it('해가 바뀌어도(2027-01-01~06-30) 지방 한도를 계산한다', () => {
    for (const day of ['2027-01-01', '2027-06-30']) {
      const rule = limitRule(reg, { zone: 'non', area: 'loc', holding: 'none', sector: 'bank', price: 3e8 }, day);
      expect(rule.stress).toBe(0.75);
    }
  });
  it('규제 수치가 null이면 계산 안 함', () => {
    const nullReg = structuredClone(reg);
    nullReg.dsrCap.bank = null;
    const rule = limitRule(nullReg, { zone: 'non', area: 'cap', holding: 'none', sector: 'bank', price: 6e8 }, '2026-12-04');
    expect(calcLimit(rule, { price: 6e8, income: 7e7, existingAnnual: 0, ratePct: 4.95, years: 30 }).ok).toBe(false);
  });
});

describe('갈아타기: 옛 사이트와 결과 동일', () => {
  it('기본값 2억5천 5.6→4.86 25년, 1.2%, 14/36개월, 비용 15만', () => {
    const B = 2.5e8, o = 5.6, nr = 4.86, n = 300, fr = 1.2, el = 14, per = 36, etc = 150_000;
    const mo = legacyPmt(B, o, n), mn = legacyPmt(B, nr, n), save = mo - mn;
    const fee = B * fr / 100 * Math.max(0, per - el) / per, cost = fee + etc, net = save * n - cost, be = Math.ceil(cost / save);
    const R = refinance({ balance: B, oldRatePct: o, newRatePct: nr, months: n, feeRatePct: fr, elapsedMonths: el, periodMonths: per, otherCosts: etc });
    expect(R.monthlySave).toBeCloseTo(save, 6);
    expect(R.fee).toBeCloseTo(fee, 6);
    expect(R.net).toBeCloseTo(net, 2);
    expect(R.breakEven).toBe(be);
  });
  it('새 금리가 더 높으면 손익분기 없음', () => {
    const R = refinance({ balance: 1e8, oldRatePct: 4, newRatePct: 4.5, months: 240, feeRatePct: 1, elapsedMonths: 0, periodMonths: 36, otherCosts: 0 });
    expect(R.breakEven).toBeNull();
    expect(R.net).toBeLessThan(0);
  });
});
