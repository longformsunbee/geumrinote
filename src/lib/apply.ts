// /apply/ 이번 주 청약 단지 대출 계산. 화면과 분리해 테스트한다.
// 일반분양 잔금대출의 LTV·DSR·전입의무는 입주 때 규정이 아니라 입주자모집공고일 당시 규정을 따른다.
// 그래서 공고일이 regulation.json 기준일 이후인 단지만 지금 규제 수치로 계산한다.
import { limitRule, type Regulation, type Area, type Zone } from './calc';
import { isCapital } from './check';
import applyJson from '../data/apply-week.json';

export interface ApplyType { type: string; area: number; price: number }
export interface Complex {
  id: string; name: string; kind: 'public' | 'private'; region: string; sido: string; address: string;
  households: number; noticeDate: string; specialDate: string; firstDate: string; winnerDate: string;
  moveIn: string; zone: Zone; priceCap: boolean | null; noticeUrl: string; types: ApplyType[];
}
export interface ApplyWeek {
  weekFrom: string; weekTo: string; checkedAt: string; source: string; sourceUrl: string; zoneBasis: string; complexes: Complex[];
}
export const applyWeek = applyJson as ApplyWeek;

export const areaOf = (c: Pick<Complex, 'sido'>): Area => (isCapital(c.sido) ? 'cap' : 'loc');

/** 주택형 하나의 잔금대출 예상 한도(LTV·주택가격별 한도만, 분양가 기준). DSR·신용 심사 전 값이다. */
export interface TypeLimit { ltv: number | null; cap: number | null; limit: number | null; self: number | null }
export function typeLimit(reg: Regulation, c: Pick<Complex, 'zone' | 'sido'>, price: number, holding: 'none' | 'first', today: string): TypeLimit {
  const rule = limitRule(reg, { zone: c.zone, area: areaOf(c), holding, sector: 'bank', price }, today);
  if (rule.ltv === null) return { ltv: null, cap: rule.cap, limit: null, self: null };
  const byLtv = Math.floor((price * rule.ltv) / 100 / 1_000_000) * 1_000_000;
  const limit = rule.cap !== null ? Math.min(byLtv, rule.cap) : byLtv;
  return { ltv: rule.ltv, cap: rule.cap, limit, self: price - limit };
}

/** 전용면적 → 평 (공급면적 아님) */
export const pyeong = (m2: number) => Math.round((m2 / 3.3058) * 10) / 10;

/** 단지 대표 분양가 범위 */
export function priceRange(c: Complex): [number, number] {
  const p = c.types.map((t) => t.price);
  return [Math.min(...p), Math.max(...p)];
}

/** 'YYYY-MM-DD' 또는 'A~B' → '12.07(월)' 꼴 */
const WD = ['일', '월', '화', '수', '목', '금', '토'];
export function dayLabel(s: string): string {
  return s.split('~').map((d) => {
    const [y, m, dd] = d.split('-').map(Number);
    const w = WD[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
    return `${String(m).padStart(2, '0')}.${String(dd).padStart(2, '0')}(${w})`;
  }).join(' ~ ');
}
export const ymLabel = (s: string) => { const [y, m] = s.split('-'); return `${y}년 ${Number(m)}월`; };
