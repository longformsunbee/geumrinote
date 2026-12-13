// 주간 체감 투표 화면 계산 확인
import { describe, it, expect } from 'vitest';
import { pollPercents, pollStatusText, POLL_ISSUE_RE, POLL_SHOW_MIN, POLL_CHOICES } from '../src/lib/weeklyPoll';
import { issues } from '../src/lib/weekly';

const sql = Object.values(import.meta.glob<string>('/supabase/rate_weekly_poll.sql', { query: '?raw', import: 'default', eager: true }))[0];

describe('체감 투표', () => {
  it('비율은 합이 100이 되고, 0명이면 모두 0', () => {
    expect(pollPercents({ up: 1, same: 1, down: 1 })).toEqual({ up: 34, same: 33, down: 33 });
    expect(pollPercents({ up: 2, same: 1, down: 0 })).toEqual({ up: 67, same: 33, down: 0 });
    expect(pollPercents({ up: 0, same: 0, down: 0 })).toEqual({ up: 0, same: 0, down: 0 });
    for (const c of [{ up: 7, same: 5, down: 1 }, { up: 3, same: 3, down: 3 }, { up: 10, same: 0, down: 1 }]) {
      const p = pollPercents(c);
      expect(p.up + p.same + p.down).toBe(100);
    }
  });
  it(`${POLL_SHOW_MIN}명 전에는 비율 대신 안내만`, () => {
    expect(pollStatusText(3, 10, null)).toBe('');
    expect(pollStatusText(3, 10, 'up')).toBe('골랐어요. 10명 이상 모이면 결과를 보여 드려요.');
    expect(pollStatusText(12, 10, 'down')).toBe("12명이 답했어요 · 나는 '내렸다'");
    expect(pollStatusText(1200, 10, null)).toBe('1,200명이 답했어요');
  });
  it('브리핑 호 번호는 모두 DB가 받는 형식이다', () => {
    expect(issues.every((i) => POLL_ISSUE_RE.test(i.id))).toBe(true);
  });
  it('선택지는 DB와 같다', () => {
    expect(sql).toContain("choice in ('up', 'same', 'down')");
    expect(POLL_CHOICES.map((c) => c.v)).toEqual(['up', 'same', 'down']);
  });
});
