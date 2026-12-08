import { describe, it, expect } from 'vitest';
import { issues, latest, delta, deltaLabel, linePath, md } from '../src/lib/weekly';

describe('주간 금리 브리핑', () => {
  it('최신 호가 맨 앞이고 지표·일정이 있다', () => {
    expect(latest).toBe(issues[0]);
    expect(latest.indicators.length).toBeGreaterThan(0);
    expect(latest.series.points.length).toBeGreaterThan(1);
    for (let k = 1; k < issues.length; k++) expect(issues[k - 1].publishedAt >= issues[k].publishedAt).toBe(true);
  });
  it('변화폭 표시', () => {
    expect(delta({ prev: 3.4, curr: 3.6 })).toBe(0.2);
    expect(deltaLabel(0.2)).toBe('+0.20%p');
    expect(deltaLabel(-0.036)).toBe('−0.036%p');
    expect(deltaLabel(0)).toBe('변동 없음');
    expect(deltaLabel(delta({ prev: null, curr: 1 }))).toBe('확인 중');
  });
  it('그래프 좌표: 가장 높은 값이 위, 낮은 값이 아래', () => {
    const r = linePath([{ date: '2026-12-01', value: 4 }, { date: '2026-12-02', value: 4.2 }], 100, 50, 10);
    expect(r.xy[1][1]).toBeLessThan(r.xy[0][1]);
    expect(md('2026-12-09', true)).toBe('12.09(수)');
  });
});
