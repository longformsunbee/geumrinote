// sitemap.xml (GUIDE Phase 8). 검색에 내보낼 페이지만 담는다:
// noindex 페이지(결과·스타일 가이드)와 draft 글은 뺀다. 새 정적 페이지를 만들면 STATIC에 추가.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { url } from '../lib/nav';

const STATIC = [
  '', 'rates/', 'rates/indicators/', 'apt/', 'jeonse/', 'refi/', 'rates/weekly/', 'apply/', 'apply/join/', 'apply/partner/', 'redev/', 'redev/member/', 'redev/buyer/', 'redev/union/', 'find/', 'check/', 'tools/',
  'tools/payment/', 'tools/limit/', 'tools/refinance/', 'tools/prepayment/', 'tools/timeline/', 'tools/land/',
  'guide/', 'qna/', 'faq/', 'consult/', 'about/', 'privacy/', 'terms/',
];

export const GET: APIRoute = async ({ site }) => {
  const loans = (await getCollection('loans')).sort((a, b) => a.data.order - b.data.order).map((e) => ({ path: `loans/${e.id}/` }));
  const art = async (k: 'guide' | 'qna') => (await getCollection(k)).filter((e) => !e.data.draft)
    .map((e) => ({ path: `${k}/${e.id}/`, lastmod: e.data.updatedAt ?? e.data.publishedAt }));
  const pages: { path: string; lastmod?: string }[] = [...STATIC.map((path) => ({ path })), ...loans, ...(await art('guide')), ...(await art('qna'))];
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + pages.map((p) => `  <url><loc>${new URL(url(p.path), site).href}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`).join('\n')
    + '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
