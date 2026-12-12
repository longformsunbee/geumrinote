import { describe, it, expect } from 'vitest';
import { gg, parseFeed, GONGGAM } from '../src/lib/gonggam';

describe('아파트공감 연결', () => {
  it('링크에 유입 표시를 붙인다', () => {
    expect(gg('stories/', 'home_card')).toBe(`${GONGGAM}stories/?utm_source=geumrinote&utm_medium=home_card`);
    expect(gg('story/?id=3', 'home_story')).toBe(`${GONGGAM}story/?id=3&utm_source=geumrinote&utm_medium=home_story`);
  });
  it('피드에서 아파트공감 주소의 이야기만 최대 3개 쓴다', () => {
    const s = (id: number, url = `${GONGGAM}story/?id=${id}`) => ({ id, title: `이야기 ${id}`, category: '고민', status: 'gathering', empathy: id, url });
    const rows = parseFeed({ updatedAt: 'x', stories: [s(1), s(2, 'https://evil.example/x'), s(3), s(4), s(5)] });
    expect(rows?.map((r) => r.id)).toEqual([1, 3, 4]);
  });
  it('형식이 다르거나 비면 null', () => {
    expect(parseFeed(null)).toBeNull();
    expect(parseFeed({ stories: [] })).toBeNull();
    expect(parseFeed({ stories: [{ id: 1, title: ' ', url: GONGGAM, empathy: 1 }] })).toBeNull();
  });
});
