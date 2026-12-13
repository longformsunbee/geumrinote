// /tips/stamp.json: 이 배포에 들어간 공개 꿀팁의 지문. 매시간 tips-refresh 작업이 Supabase 와 비교해
// 다르면(새로 승인·숨김·요약 수정) 사이트를 다시 올린다. 사람이 보는 페이지가 아니다.
import type { APIRoute } from 'astro';
import { publicTips } from '../../lib/tipsData';
import { tipsStamp } from '../../lib/tipsStamp';

export const GET: APIRoute = async () => {
  const tips = await publicTips();
  return new Response(JSON.stringify({ stamp: tipsStamp(tips), count: tips.length }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
