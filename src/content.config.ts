// 콘텐츠 컬렉션 (GUIDE 12-1). 상품 랜딩(9-4)은 src/content/loans/{slug}.md 의 frontmatter 하나로 채운다.
// 문안이 아직 없으면 항목을 비워 두면 된다 → 화면에 "[작성 필요: 섹션명]"이 눈에 띄게 나온다.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const link = z.object({ title: z.string(), href: z.string() });
const titled = z.object({ title: z.string(), desc: z.string().optional() });

const loans = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/loans' }),
  schema: z.object({
    order: z.number(),
    short: z.string(),                          // 다른 상품 링크에 쓰는 짧은 이름
    title: z.string(),                          // H1
    metaDescription: z.string().optional(),
    // 1. hero
    eyebrow: z.string().optional(),
    sub: z.string().optional(),
    strengths: z.array(z.string()).optional(),  // 3개
    widget: z.enum(['balance', 'refinance', 'policy']).optional(),
    // 2. 하위목적
    subPurposes: z.array(z.object({ title: z.string(), badge: z.string().optional(), desc: z.string().optional(), href: z.string().optional() })).optional(),
    // 사장님 아파트담보 "이런 경우" 카드 수(문안 전 자리), 갈아타기 단계
    situations: z.array(titled).optional(),
    situationsCount: z.number().optional(),
    steps: z.array(titled).optional(),
    // 3. 대표 수치: 공시 데이터에서 계산 (지어내지 않음)
    keyNumbers: z.array(z.enum(['mortgage', 'jeonse', 'credit', 'cofix', 'base'])).default([]),
    // 4~6
    chips: z.array(z.object({ label: z.string(), href: z.string() })).optional(),
    trust: z.array(z.string()).optional(),
    related: z.object({ guides: z.array(link).default([]), qna: z.array(link).default([]) }).optional(),
    // 7~13 가이드 본문
    intro: z.array(z.string()).optional(),
    checklist: z.array(z.object({ title: z.string(), desc: z.string().optional(), example: z.string().optional() })).optional(),
    terms: z.array(z.object({ term: z.string(), desc: z.string().optional(), tip: z.string().optional() })).optional(),
    types: z.array(titled).optional(),
    targets: z.array(z.string()).optional(),
    requirements: z.array(z.string()).optional(),
    faq: z.array(z.object({ q: z.string(), a: z.string().optional() })).optional(),
    // 14~15
    updatedAt: z.string().optional(),            // "2026년 12월 기준"
    stickyCta: z.object({ text: z.string(), button: z.string(), href: z.string() }),
    tools: z.array(z.enum(['payment', 'limit', 'refinance', 'prepayment', 'timeline'])).default([]),
  }),
});

export const collections = { loans };
