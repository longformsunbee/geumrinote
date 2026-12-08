import { describe, it, expect } from 'vitest';
import { archive, stageOf, norm, groupedByRegion, weekIds } from '../src/lib/apply-archive';

describe('최근 12개월 청약 단지 목록', () => {
  it('단지마다 공고번호·이름·지역·공고일·공고문 주소가 있고 겹치지 않는다', () => {
    expect(archive.complexes.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    for (const c of archive.complexes) {
      expect(c.id).toMatch(/^\d{10}$/);
      expect(c.name.length).toBeGreaterThan(0);
      expect(c.region.length).toBeGreaterThan(0);
      expect(c.noticeDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.noticeUrl).toMatch(/^https:\/\//);
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
    }
  });
  it('이번 주 상세 단지도 목록에 들어 있다', () => {
    for (const id of weekIds) expect(archive.complexes.some((c) => c.id === id)).toBe(true);
  });
  it('단계: 당첨 발표 전 → 계약 예정 → 계약 뒤', () => {
    const c = { winnerDate: '2026-12-16', contractFrom: '2027-01-05' };
    expect(stageOf(c, '2026-12-09')).toBe('subscribe');
    expect(stageOf(c, '2026-12-20')).toBe('contract');
    expect(stageOf(c, '2027-01-05')).toBe('interim');
    expect(stageOf({ winnerDate: null, contractFrom: null }, '2026-12-09')).toBe('interim');
  });
  it('검색어 정리: 공백·괄호를 무시한다', () => {
    expect(norm('일광 THE S')).toBe(norm('일광the s'));
    expect(norm('파크밸리 2단지(D1-2블록)')).toBe('파크밸리2단지d12블록');
  });
  it('신청서 목록은 지역별로 묶인다', () => {
    const g = groupedByRegion([{ id: '1', name: '나', region: '경기' }, { id: '2', name: '가', region: '경기' }, { id: '3', name: '다', region: '서울' }]);
    expect(g[0]).toEqual({ region: '경기', items: [{ id: '2', name: '가' }, { id: '1', name: '나' }] });
  });
});
