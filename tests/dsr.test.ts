import { describe, it, expect } from 'vitest';
import { stressSharePct, debtAnnual, dsrPct } from '../src/lib/dsr';
import { calcLimit, limitRule, type Regulation } from '../src/lib/calc';
import regJson from '../src/data/regulation.json';

const S = regJson.stressShare, Y = regJson.debtYears;

describe('금리 유형별 스트레스 금리 반영 비율 (금융위 2026.12.10 <표2>)', () => {
  it('30년 만기 예시와 같다', () => {
    const row = (strict: boolean, t: 'mix' | 'cyc') => [4, 5, 9, 15, 21].map((f) => stressSharePct(S, strict, t, f, 30));
    expect(row(true, 'mix')).toEqual([100, 80, 60, 40, 0]);
    expect(row(true, 'cyc')).toEqual([100, 40, 30, 20, 0]);
    expect(row(false, 'mix')).toEqual([100, 60, 40, 20, 0]);
    expect(row(false, 'cyc')).toEqual([100, 30, 20, 10, 0]);
  });
  it('변동 100%, 전 기간 고정 0%', () => {
    expect(stressSharePct(S, true, 'var', 5, 30)).toBe(100);
    expect(stressSharePct(S, true, 'fix', 5, 30)).toBe(0);
  });
});

describe('기존 대출의 1년 원리금', () => {
  const a = (kind: Parameters<typeof debtAnnual>[0]['kind'], balance: number, ratePct: number, yearsLeft = 0) => debtAnnual({ kind, balance, ratePct, yearsLeft }, Y);
  it('원금을 나누는 종류', () => {
    expect(a('credit', 5e7, 5.5).annual).toBeCloseTo(12_750_000, 4);
    expect(a('minus', 5e7, 5.5).annual).toBeCloseTo(12_750_000, 4);
    expect(a('nonmort', 8e7, 5).annual).toBeCloseTo(14_000_000, 4);
    expect(a('midloan', 25e7, 4).annual).toBeCloseTo(20_000_000, 4);
  });
  it('전세는 이자만', () => expect(a('jeonse', 2e8, 4).annual).toBeCloseTo(8_000_000, 4));
  it('매달 원금을 갚는 대출은 실제 상환액 (3억 4.95% 30년 = 월 1,601,310원)', () => {
    expect(a('mort', 3e8, 4.95, 30).annual / 12).toBeCloseTo(1_601_310.4, 0);
  });
  it('1년 안에 끝나는 할부는 남은 원금 + 이자', () => expect(a('install', 6e6, 6, 0.5).annual).toBeCloseTo(6_180_000, 4));
  it('빈칸이 있으면 0으로 두고 무엇이 비었는지 알린다', () => {
    expect(a('mort', 1e8, 4)).toMatchObject({ annual: 0, missing: ['남은 기간'] });
    expect(a('minus', 0, 0).missing).toEqual(['한도', '금리']);
  });
});

describe('내 DSR', () => {
  it('DSR로 정해진 한도를 빌리면 기준 비율과 같다', () => {
    const rule = limitRule(regJson as Regulation, { zone: 'non', area: 'cap', holding: 'none', sector: 'bank', price: 2e9 }, '2026-12-23');
    const r = calcLimit(rule, { price: 2e9, income: 7e7, existingAnnual: 12_750_000, ratePct: 4.95, years: 30 });
    expect(r.ok && r.binding).toBe('DSR');
    if (r.ok) expect(dsrPct(7e7, 12_750_000, r.limit, 4.95 + r.stress, r.n)).toBeCloseTo(40, 6);
  });
  it('소득이 없으면 null', () => expect(dsrPct(0, 0, 1e8, 4, 360)).toBeNull());
});
