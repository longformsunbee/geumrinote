// 콘텐츠 컬렉션 (GUIDE 12-1). 상품 랜딩(9-4)은 src/content/loans/{slug}.md 의 frontmatter 하나로 채운다.
// 문안이 아직 없으면 항목을 비워 두면 된다 → 화면에 "[작성 필요: 섹션명]"이 눈에 띄게 나온다.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { GUIDE_CATEGORIES } from './lib/seo';

const link = z.object({ title: z.string(), href: z.string() });
const titled = z.object({ title: z.string(), desc: z.string().optional() });

const loans = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/loans' }),
  schema: z.object({
    order: z.number(),
    short: z.string(),                          // 다른 상품 링크에 쓰는 짧은 이름
    title: z.string(),                          // H1
    metaTitle: z.string().optional(),           // A20: "[상품] 금리비교 | 키워드·키워드"
    metaDescription: z.string().optional(),
    // 1. hero
    eyebrow: z.string().optional(),
    sub: z.string().optional(),
    strengths: z.array(z.string()).optional(),  // 3개
    heroCta: z.object({ label: z.string(), href: z.string(), desc: z.string().optional() }).optional(), // 히어로 주 버튼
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

// 가이드·Q&A 글 (GUIDE 9-7, A13). 본문도 frontmatter로 받는다: 요약 → 목차 → 번호 섹션(문단 + 2열 표) → FAQ 3 → 계산기 CTA → 출처.
// 비운 항목은 화면에 [작성 필요]로 보인다. draft: true면 검색 제외(noindex·사이트맵 제외).

// YAML은 따옴표 없는 2026-12-04를 날짜로 읽는다 → 항상 "YYYY-MM-DD" 문자열로 맞춘다.
const day = z.union([z.string(), z.date()]).transform((v) => (typeof v === 'string' ? v : v.toISOString().slice(0, 10)));

const article = z.object({
  title: z.string(),                           // "[궁금증]｜[해결 방법/비교표]"
  description: z.string().optional(),
  category: z.enum(GUIDE_CATEGORIES),
  publishedAt: day,                            // YYYY-MM-DD
  updatedAt: day.optional(),
  draft: z.boolean().default(false),
  question: z.string().optional(),             // Q&A: 질문 원문
  summary: z.array(z.string()).optional(),     // 2문단
  sections: z.array(z.object({
    title: z.string(),
    body: z.array(z.string()).optional(),
    table: z.object({ caption: z.string().optional(), head: z.tuple([z.string(), z.string()]), rows: z.array(z.tuple([z.string(), z.string()])) }).optional(),
  })).default([]),
  faq: z.array(z.object({ q: z.string(), a: z.string().optional() })).optional(),
  tool: z.enum(['payment', 'limit', 'refinance', 'prepayment', 'timeline']).optional(),
  sources: z.array(z.object({ title: z.string(), href: z.string().optional(), date: z.string().optional() })).optional(),
});

const guide = defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/guide' }), schema: article });
const qna = defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/qna' }), schema: article });

export const collections = { loans, guide, qna };
