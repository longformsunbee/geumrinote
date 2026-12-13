// 홈 첫 방문 소개 '왜 금리공감인가?' 확인
import { describe, it, expect } from 'vitest';
import { INTRO_FEATURES, INTRO_STEPS } from '../src/lib/intro';

const comp = Object.values(import.meta.glob<string>('/src/components/home/WhyIntro.astro', { query: '?raw', import: 'default', eager: true }))[0];
const home = Object.values(import.meta.glob<string>('/src/pages/index.astro', { query: '?raw', import: 'default', eager: true }))[0];
const pages = import.meta.glob<string>('/src/pages/**/*.astro', { query: '?raw', import: 'default', eager: true });

describe('왜 금리공감인가 소개', () => {
  it('단계 수와 화면의 단계가 같다', () => {
    expect(comp.match(/data-step="\d"/g)).toHaveLength(INTRO_STEPS);
  });
  it('처음엔 숨겨 두어 검색엔진·JS 꺼진 브라우저에는 원래 홈이 보인다', () => {
    expect(comp).toMatch(/<div class="wi"[^>]*\shidden[\s>]/);
    expect(comp).toContain("localStorage.getItem('gg-intro-seen')");
    expect(comp).toContain('data-wi-skip');
  });
  it('홈에만 붙는다', () => {
    const users = Object.entries(pages).filter(([, src]) => src.includes('<WhyIntro')).map(([p]) => p);
    expect(users).toEqual(['/src/pages/index.astro']);
    expect(home).toContain('{INTRO_ON && <WhyIntro slot="top" />}');
  });
  it('지금 열린 공감 기능은 금리 꿀팁과 같은 고민 두 가지뿐이고, 나머지는 준비 중으로 보인다', () => {
    expect(INTRO_FEATURES.filter((f) => f.ready).map((f) => f.id)).toEqual(['tips', 'same-worry']);
    expect(INTRO_FEATURES.filter((f) => !f.ready)).toHaveLength(3);
  });
});

describe('소개 화면 보류 (2026-12-13)', () => {
  it('공감 기능을 다 만들기 전까지는 꺼 둔다', async () => {
    const { INTRO_ON } = await import('../src/lib/intro');
    expect(INTRO_ON).toBe(false);
  });
});
