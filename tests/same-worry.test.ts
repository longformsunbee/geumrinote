// '나도 같은 고민이에요' 열쇠·문구 확인
import { describe, it, expect } from 'vitest';
import { sameWorryKey, sameWorryText, SAME_WORRY_KEY_RE, SAME_WORRY_SHOW_MIN } from '../src/lib/sameWorry';

const files = Object.keys(import.meta.glob(['/src/content/qna/*.md', '/src/content/guide/*.md']));

describe('같은 고민 버튼', () => {
  it('모든 Q&A·가이드 글 주소가 DB 가 받는 열쇠 형식이다', () => {
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const [, kind, id] = f.match(/\/content\/(qna|guide)\/(.+)\.md$/)!;
      expect(sameWorryKey(kind as 'qna' | 'guide', id)).toMatch(SAME_WORRY_KEY_RE);
    }
  });
  it('화면의 열쇠 형식과 DB 의 형식 검사가 같다', () => {
    const sql = Object.values(import.meta.glob<string>('/supabase/rate_page_empathy.sql', { query: '?raw', import: 'default', eager: true }))[0];
    const db = SAME_WORRY_KEY_RE.source.replace(/\\\//g, '/');
    expect(sql.split(`'${db}'`).length - 1).toBe(2);
  });
  it('기준보다 적으면 숫자를 숨기고, 넘으면 보여 준다', () => {
    expect(sameWorryText(SAME_WORRY_SHOW_MIN - 1, SAME_WORRY_SHOW_MIN, false)).toBe('');
    expect(sameWorryText(1, SAME_WORRY_SHOW_MIN, true)).toContain('공감했어요');
    expect(sameWorryText(128, SAME_WORRY_SHOW_MIN, false)).toBe('128명이 같은 고민이에요');
    expect(sameWorryText(1280, SAME_WORRY_SHOW_MIN, true)).toBe('나를 포함해 1,280명이 같은 고민이에요');
  });
});
