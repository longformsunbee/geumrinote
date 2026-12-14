// sitemap.xml (GUIDE Phase 8). 검색에 내보낼 페이지만 담는다:
// noindex 페이지(결과·상담신청·개인정보처리방침·이용안내·스타일 가이드)와 draft 글은 뺀다. 새 정적 페이지를 만들면 STATIC에 추가.
// lastmod: 글은 수정일(없으면 작성일), 금리 데이터 페이지는 자료 확인일(meta.checkedAt). 날짜를 모르는 페이지는 지어내지 않고 생략.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { url } from '../lib/nav';
import { meta } from '../lib/data';
import { publicTips } from '../lib/tipsData';
import { PUSH_OPEN_DATE } from '../lib/push';

const STATIC = [
  '', 'rates/', 'rates/indicators/', 'apt/', 'jeonse/', 'refi/', 'rates/weekly/', 'apply/', 'apply/join/', 'apply/partner/', 'redev/', 'redev/member/', 'redev/buyer/', 'redev/union/', 'find/', 'check/', 'tools/',
  'tools/payment/', 'tools/limit/', 'tools/apt-limit/', 'tools/refinance/', 'tools/biz-refinance/', 'tools/prepayment/', 'tools/timeline/', 'tools/land/',
  'guide/', 'qna/', 'faq/', 'about/', 'intro/', 'gonggam/', ...(PUSH_OPEN_DATE ? ['alerts/'] : []),
];
/** 공시 금리를 보여 주는 페이지: 자료 확인일을 lastmod로 */
const DATA_PAGES = new Set(['', 'rates/', 'rates/indicators/', 'rates/weekly/']);

export const GET: APIRoute = async ({ site }) => {
  const loans = (await getCollection('loans')).sort((a, b) => a.data.order - b.data.order).map((e) => ({ path: `loans/${e.id}/`, lastmod: meta.checkedAt }));
  const art = async (k: 'guide' | 'qna') => (await getCollection(k)).filter((e) => !e.data.draft)
    .map((e) => ({ path: `${k}/${e.id}/`, lastmod: e.data.updatedAt ?? e.data.publishedAt }));
  // 금리 꿀팁: 공개 글이 있을 때만 목록과 글 주소를 넣는다(빈 목록 화면은 noindex).
  const tipRows = await publicTips();
  const tips = tipRows.length ? [{ path: 'tips/' }, ...tipRows.map((t) => ({ path: `tips/${t.id}/`, lastmod: t.updated_at.slice(0, 10) }))] : [];
  const pages: { path: string; lastmod?: string }[] = [...STATIC.map((path) => ({ path, lastmod: DATA_PAGES.has(path) ? meta.checkedAt : undefined })), ...loans, ...(await art('guide')), ...(await art('qna')), ...tips];
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + pages.map((p) => `  <url><loc>${new URL(url(p.path), site).href}</loc>${p.lastmod ? `<lastmod>${p.lastmod}</lastmod>` : ''}</url>`).join('\n')
    + '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
