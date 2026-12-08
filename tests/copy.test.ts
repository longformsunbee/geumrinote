// 금지 표현 자동 검사 (GUIDE 14-2, 14-3, Phase 9): 화면 문구에 최상급·보장성 표현이 들어가면 빌드가 멈춘다.
// 금지 이유를 설명하는 주석(“금지”라는 말이 같은 줄에 있는 경우)은 건너뛴다.
import { describe, it, expect } from 'vitest';

const BANNED: [RegExp, string][] = [
  [/최저/, '최저 → "가장 낮은", "금리 범위"'],
  [/(?<!채권)최고/, '최고 → "가장 높은" (법률 용어 채권최고액은 제외)'],
  [/최다/, '최다'],
  [/무조건/, '무조건'],
  [/보장/, '보장'],
  [/No\.?\s?1|넘버원|업계\s?1위/i, 'No.1·업계 1위'],
  [/100\s?%\s?(승인|가능|보장|확정|통과)/, '100% 승인'],
  [/만족도\s?\d+\s?%/, '만족도 N%'],
  [/가장\s?싼|제일\s?싼/, '가장 싼'],
  [/승인\s?(보장|확정|확실)|확실한\s?승인|누구나\s?(승인|대출)/, '승인 보장'],
];

// Vite가 테스트 시점에 src 전체 문구를 문자열로 읽어 온다(Node 타입 없이 동작).
const SOURCES = import.meta.glob<string>(['/src/**/*.{astro,ts,json,md}', '/public/robots.txt'], { query: '?raw', import: 'default', eager: true });

describe('금지 표현이 화면 문구에 없다', () => {
  const all = Object.entries(SOURCES);
  it('검사할 파일이 있다', () => expect(all.length).toBeGreaterThan(30));
  for (const [re, label] of BANNED) {
    it(label, () => {
      const hits: string[] = [];
      for (const [f, text] of all) {
        text.split('\n').forEach((line, i) => {
          if (re.test(line) && !line.includes('금지')) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
        });
      }
      expect(hits).toEqual([]);
    });
  }
});
