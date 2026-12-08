import { describe, it, expect } from 'vitest';
import { interimSchedule, interimFirst } from '../src/lib/apply-interim';
import { archive } from '../src/lib/apply-archive';

describe('공고문 중도금 납부일 정리본', () => {
  const ids = new Set(archive.complexes.map((c) => c.id));
  it('정리된 단지는 모두 최근 12개월 목록에 있다', () => {
    for (const id of Object.keys(interimSchedule.items)) expect(ids.has(id)).toBe(true);
  });
  it('1회차는 첫 납부일이고 납부일은 날짜순이다', () => {
    for (const s of Object.values(interimSchedule.items)) {
      if (!s.first) { expect(s.dates).toEqual([]); expect(s.check).toBeTruthy(); continue; }
      expect(s.first).toBe(s.dates[0]);
      for (const d of s.dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect([...s.dates].sort()).toEqual(s.dates);
    }
  });
  it('모르는 단지는 null', () => expect(interimFirst('0000000000')).toBeNull());
});
