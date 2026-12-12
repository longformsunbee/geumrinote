// 아파트공감 '오늘의 대출 금리' 위젯용 공개 피드 (src/lib/gonggam.ts 참고). 빌드할 때마다(자료 자동 갱신 포함) 새로 만든다.
import type { APIRoute } from 'astro';
import indicators from '../../data/indicators.json';

const PICK = ['base', 'cofix_new', 'bankbond5', 'cofix_balance'] as const;

export const GET: APIRoute = ({ site }) => {
  const items = PICK.map((id) => indicators.items.find((i) => i.id === id)).filter((i) => !!i).map((i) => ({
    id: i.id, name: i.name, value: i.value, change: i.change, announcedAt: i.announcedAt, label: i.label,
  }));
  const body = { site: '금리노트', url: new URL('rates/indicators/', site).href, updatedAt: new Date().toISOString(), items };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
