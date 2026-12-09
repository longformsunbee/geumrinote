import { describe, it, expect } from 'vitest';
import { applyWeek, allWeeks, pickWeek, payPlan, afterInterest, areaOf, dayLabel, pyeong, ymShort } from '../src/lib/apply';

describe('이번 주 청약 단지 중도금', () => {
  it('단지마다 분양가·중도금 회차·납부일이 있다', () => {
    expect(applyWeek.complexes.length).toBeGreaterThan(0);
    for (const c of allWeeks.flatMap((w) => w.complexes)) {
      expect(c.types.length).toBeGreaterThan(0);
      for (const t of c.types) expect(t.price).toBeGreaterThan(100_000_000);
      expect(c.interim.dates.length).toBe(c.interim.count);
      expect(c.interim.deposit + c.interim.interim).toBeLessThan(100);
      expect([...c.interim.dates].sort()).toEqual(c.interim.dates);
      if (c.interim.count) expect(c.interim.dates.at(-1)! < `${c.moveIn}-32`).toBe(true);
      expect(c.noticeUrl).toMatch(/^https:\/\//);
    }
  });
  it('계약금 5%·중도금 60%·잔금 35% 나누기', () => {
    const p = payPlan(443_000_000, { deposit: 5, interim: 60, count: 6 });
    expect(p.deposit).toBe(22_150_000);
    expect(p.interim).toBe(265_800_000);
    expect(p.perRound).toBe(44_300_000);
    expect(p.balance).toBe(155_050_000);
  });
  it('이자후불제: 회차별 실행일부터 입주예정월 1일까지 단리', () => {
    // 6억 × 60% = 3.6억, 1회분 3.6억을 정확히 365일 → 4% 이자 1,440만
    const v = afterInterest(600_000_000, { interim: 60, count: 1, dates: ['2027-01-01'] }, '2028-01', 4);
    expect(v).toBe(14_400_000);
    // 입주 뒤에 잡힌 회차는 이자 0
    expect(afterInterest(600_000_000, { interim: 60, count: 1, dates: ['2029-02-01'] }, '2029-01', 4)).toBe(0);
  });
  it('표시 도우미', () => {
    expect(areaOf({ sido: 'incheon' })).toBe('cap');
    expect(dayLabel('2026-12-07~2026-12-08')).toBe('12.07(월) ~ 12.08(화)');
    expect(pyeong(84.89)).toBe(25.7);
    expect(ymShort('2027-05-19')).toBe('27.05');
  });
});

describe('pickWeek', () => {
  const w = (weekFrom: string, n = 1) => ({ weekFrom, weekTo: '', checkedAt: '', source: '', sourceUrl: '', zoneBasis: '', complexes: Array(n).fill({}) }) as any;
  it('다음 주 시작일 전에는 이번 주, 시작일부터는 다음 주', () => {
    const ws = [w('2026-12-07'), w('2026-12-14')];
    expect(pickWeek(ws, '2026-12-13').weekFrom).toBe('2026-12-07');
    expect(pickWeek(ws, '2026-12-14').weekFrom).toBe('2026-12-14');
  });
  it('다음 주 파일이 비어 있으면 이번 주를 그대로 쓴다', () => {
    expect(pickWeek([w('2026-12-07'), w('2026-12-14', 0)], '2026-12-15').weekFrom).toBe('2026-12-07');
  });
});
