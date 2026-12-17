// 단지·타입 시세 불러오기 (Supabase rate_apt_price_of). 화면에 금액을 보여 주지 않고 계산에만 쓴다.
// 2026-12-17: 결과 주소·공유 링크에 시세 숫자를 넣지 않으려고, 결과·조건 수정 화면이 열릴 때 다시 불러온다.
import { READY, sb } from './sb';

/** 못 불러오면 0 */
export async function loadAptPrice(cid: string, type: string): Promise<number> {
  if (!READY) return 0;
  try {
    const { data, error } = await sb().rpc('rate_apt_price_of', { p_cid: cid, p_type: type });
    const row = !error && Array.isArray(data) ? data[0] : null;
    return row?.price ? Number(row.price) : 0;
  } catch { return 0; }
}
