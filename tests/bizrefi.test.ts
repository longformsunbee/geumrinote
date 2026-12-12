import { describe, it, expect } from 'vitest';
import { bizRefinance } from '../src/lib/bizrefi';

const one = { balance: 100_000_000, ratePct: 7.5, guaranteePct: 0, months: 36, feePct: 1.2 };

describe('bizRefinance', () => {
  it('만기일시 1건: 이자 차이 − 수수료 − 비용, 본전 12개월', () => {
    const r = bizRefinance({ loans: [one], method: 'bl', newRatePct: 5.5, newGuaranteePct: 0, newMonths: 36, otherCosts: 800_000 })!;
    expect(r.costSave).toBeCloseTo(6_000_000, 0);
    expect(r.fees).toBeCloseTo(1_200_000, 0);
    expect(r.net).toBeCloseTo(4_000_000, 0);
    expect(r.breakEven).toBe(12);
    expect(r.longer).toBe(false);
  });

  it('보증료는 금리처럼 더해 비교한다', () => {
    const r = bizRefinance({ loans: [{ ...one, guaranteePct: 1, feePct: 0 }], method: 'bl', newRatePct: 7.5, newGuaranteePct: 0, newMonths: 36, otherCosts: 0 })!;
    expect(r.old[0].guarantee).toBeCloseTo(3_000_000, 0);
    expect(r.net).toBeCloseTo(3_000_000, 0);
  });

  it('여러 건을 묶으면 원금을 합치고 잔액 가중 평균 금리를 낸다', () => {
    const r = bizRefinance({
      loans: [one, { balance: 30_000_000, ratePct: 12, guaranteePct: 0, months: 24, feePct: 0 }, { balance: 0, ratePct: 9, guaranteePct: 0, months: 12, feePct: 0 }],
      method: 'bl', newRatePct: 6, newGuaranteePct: 0, newMonths: 48, otherCosts: 0,
    })!;
    expect(r.old).toHaveLength(2);
    expect(r.principal).toBe(130_000_000);
    expect(r.avgOldRatePct).toBeCloseTo((100 * 7.5 + 30 * 12) / 130, 6);
    expect(r.longer).toBe(true);
  });

  it('금리가 같으면 손해, 본전 시점 없음', () => {
    const r = bizRefinance({ loans: [one], method: 'eq', newRatePct: 7.5, newGuaranteePct: 0, newMonths: 36, otherCosts: 100_000 })!;
    expect(r.net).toBeLessThan(0);
    expect(r.breakEven).toBeNull();
  });

  it('원리금균등에서 기간만 늘리면 월 납입은 줄어도 이자는 늘어난다', () => {
    const r = bizRefinance({ loans: [{ ...one, feePct: 0 }], method: 'eq', newRatePct: 7.5, newGuaranteePct: 0, newMonths: 60, otherCosts: 0 })!;
    expect(r.monthlyPaySave).toBeGreaterThan(0);
    expect(r.costSave).toBeLessThan(0);
    expect(r.monthlyCostSave).toBeCloseTo(0, 6);
  });

  it('대출이 없으면 null', () => {
    expect(bizRefinance({ loans: [{ ...one, balance: 0 }], method: 'bl', newRatePct: 5, newGuaranteePct: 0, newMonths: 12, otherCosts: 0 })).toBeNull();
  });
});
