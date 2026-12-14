// 검색 노출 도우미 (GUIDE Phase 8, 16-4): 글 카테고리, 날짜 표시, 구조화 데이터(JSON-LD).
// 구조화 데이터는 화면에 실제로 보이는 내용만 담는다(없는 값을 지어내지 않음).

// 2026-12-13 사용자 결정: '금리노트'에서 '금리공감'으로 이름 변경(같은 이름의 다른 사이트 발견). 예전 이름은 alternateName으로 한동안 남긴다.
export const SITE_NAME = '금리공감';
export const FORMER_NAME = '금리노트';
export const SITE_ORIGIN = 'https://www.geumrigonggam.co.kr';

// 검색 노출 스위치. false면 모든 페이지에 noindex를 넣어 검색엔진에 나오지 않게 한다.
// 2026-12-08 첫 공개는 false. 2026-12-13 사용자 결정(AI 답변 참조 노출 지침): true로 켬.
// 상담신청·개인정보처리방침·이용안내·결과 화면·404·draft 글은 각 페이지의 noindex로 계속 뺀다.
export const SEARCH_INDEXING = true;

/** 운영 주체 (작성자 표시·구조화 데이터). 2026-12-13 사용자 결정: 작성자는 개인 이름 대신 사무소 이름. */
export const OPERATOR_NAME = '뱅크아파트공인중개사사무소';
export const PUBLISHER_NAME = `${SITE_NAME} (${OPERATOR_NAME})`;
/** 같은 운영자의 다른 채널 (Organization.sameAs). 블로그·카카오 채널 주소는 받으면 추가. */
export const SAME_AS = ['https://gonggam.bankapt.co.kr/'];

/** 웹마스터 도구 소유 확인 메타태그 값. 비어 있으면 넣지 않는다(DNS 방식은 쓰지 않음). */
export const SITE_VERIFICATION = {
  google: 'BfbZf38Q_2QvIbz5i6zrEq04UJOG9ZWatu03JG7_g4E',   // Google Search Console (2026-12-14 www.geumrigonggam.co.kr URL 접두어 속성; 옛 rate.bankapt.co.kr 값은 nlf_IO3B…) → google-site-verification
  naver: '9e3ec7f713e696c322f3d0a19b1f835d7f7abf91',    // 네이버 서치어드바이저 (2026-12-14 www.geumrigonggam.co.kr; 옛 rate.bankapt.co.kr 값은 4f6f2610…) → naver-site-verification
  bing: '',     // Bing 웹마스터도구 → msvalidate.01
};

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
    author: { '@type': 'Organization', name: OPERATOR_NAME, url: `${SITE_ORIGIN}/about/` },
    publisher: { '@type': 'Organization', name: PUBLISHER_NAME, url: `${SITE_ORIGIN}/`, logo: { '@type': 'ImageObject', url: `${SITE_ORIGIN}/apple-touch-icon.png` } },
  };
}

/** 홈용 기관 정보: 금리공감(운영: 뱅크아파트공인중개사사무소). 주소·상호는 lib/business.ts와 같은 값만 쓴다. */
export function organizationLd(o: { address: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    alternateName: [PUBLISHER_NAME, FORMER_NAME],
    url: `${SITE_ORIGIN}/`,
    logo: `${SITE_ORIGIN}/apple-touch-icon.png`,
    description: '공시된 대출금리를 모아 비교하고 월 상환액·한도·갈아타기 손익·잔금 일정을 계산해 보는 정보 사이트. 대출 상품을 판매·중개하지 않습니다.',
    sameAs: SAME_AS,
    parentOrganization: {
      '@type': 'RealEstateAgent',
      name: OPERATOR_NAME,
      url: `${SITE_ORIGIN}/about/`,
      address: { '@type': 'PostalAddress', streetAddress: o.address, addressCountry: 'KR' },
    },
  };
}

export function websiteLd() {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: `${SITE_ORIGIN}/`, inLanguage: 'ko-KR', publisher: { '@type': 'Organization', name: PUBLISHER_NAME } };
}

/** <script type="application/ld+json"> 안에 안전하게 넣을 문자열 (</script> 끊김 방지) */
export const ldJson = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c');
