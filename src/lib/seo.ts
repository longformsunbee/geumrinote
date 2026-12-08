// 검색 노출 도우미 (GUIDE Phase 8, 16-4): 글 카테고리, 날짜 표시, 구조화 데이터(JSON-LD).
// 구조화 데이터는 화면에 실제로 보이는 내용만 담는다(없는 값을 지어내지 않음).

export const SITE_NAME = '금리노트';
export const SITE_ORIGIN = 'https://longformsunbee.github.io';

// 검색 노출 스위치. false면 모든 페이지에 noindex를 넣어 검색엔진에 나오지 않게 한다.
// 2026-12-08 사용자 결정: 첫 공개는 블로그 방문자 등에게만, 검색 노출은 나중에 필요할 때 true로.
export const SEARCH_INDEXING = false;

export const GUIDE_CATEGORIES = ['주택담보대출', '잔금대출', '전세대출', '갈아타기', '정책대출', '금리 기초'] as const;
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

/** "2026-12-04" → "2026.12.04" (형식이 다르면 그대로) */
export const dotDate = (d: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.replaceAll('-', '.') : d);

export interface Crumb { name: string; href: string }   // href = 절대 주소

export function breadcrumbLd(items: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.href })),
  };
}

export interface FaqItem { q: string; a?: string }

/** 답이 비어 있는 질문은 넣지 않는다. 남는 게 없으면 null. */
export function faqLd(items: FaqItem[]) {
  const done = items.filter((f): f is Required<FaqItem> => !!f.a && f.a.trim() !== '');
  if (done.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: done.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

export function articleLd(a: { title: string; description?: string; url: string; publishedAt: string; updatedAt?: string; image: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title,
    ...(a.description ? { description: a.description } : {}),
    mainEntityOfPage: a.url,
    datePublished: a.publishedAt,
    dateModified: a.updatedAt ?? a.publishedAt,
    image: [a.image],
    author: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_ORIGIN}/geumrinote/` },
    publisher: { '@type': 'Organization', name: SITE_NAME },
  };
}

/** <script type="application/ld+json"> 안에 안전하게 넣을 문자열 (</script> 끊김 방지) */
export const ldJson = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c');
