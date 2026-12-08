// /apply/ 이번 주 청약 단지 중도금대출 안내. 화면과 분리해 테스트한다.
// 중도금 비율·회차·납부일·이자 조건은 각 단지 입주자모집공고문에서 옮긴 값이다.
// 중도금 대출 은행·금리는 계약 뒤 정해지므로 확정 전에는 null 로 두고, 확인되면 데이터에 넣어 바로 반영한다.
import { isCapital } from './check';
import applyJson from '../data/apply-week.json';

export interface ApplyType { type: string; area: number; price: number }
export interface Interim {
  /** 계약금·중도금 비율(%). 잔금은 나머지 */
  deposit: number; interim: number;
  count: number;
  /** 회차별 납부 예정일 YYYY-MM-DD */
  dates: string[];
  /** after: 이자후불제 · free: 무이자 · null: 공고문에 없음 */
  interest: 'after' | 'free' | null;
  /** 중도금 대출 알선 범위(분양가 대비 %). 공고문에 없으면 null */
  loanRatio: number | null;
  lender: string | null; rate: string | null; rateUpdatedAt: string | null;
  lenderNote: string; guarantee: string | null; limitNote: string; balanceNote: string | null; pages: string;
}
export interface Complex {
  id: string; name: string; kind: 'public' | 'private'; region: string; sido: string; address: string;
  households: number; noticeDate: string; specialDate: string; firstDate: string; winnerDate: string;
  moveIn: string; zone: 'reg' | 'non'; priceCap: boolean | null; noticeUrl: string; types: ApplyType[]; interim: Interim;
  /** 청약홈 청약 경쟁률(예: '1순위 평균 3.2:1'). 발표 전이면 없음 */
  competition?: string | null;
}
export interface ApplyWeek {
  weekFrom: string; weekTo: string; checkedAt: string; source: string; sourceUrl: string; zoneBasis: string; complexes: Complex[];
}
export const applyWeek = applyJson as ApplyWeek;

export const areaOf = (c: Pick<Complex, 'sido'>): 'cap' | 'loc' => (isCapital(c.sido) ? 'cap' : 'loc');

/** 이자후불제 예상 이자를 보여 줄 금리(%) — 금리 확정 전 가정값이며 화면에서 사용자가 고른다 */
export const AFTER_RATES = [4.0, 4.5, 5.0, 5.5] as const;

const man = (v: number) => Math.round(v / 10_000) * 10_000;

/** 분양가 → 계약금·중도금(회차당)·잔금. 만원 단위로 반올림한다. */
export function payPlan(price: number, i: Pick<Interim, 'deposit' | 'interim' | 'count'>) {
  const deposit = man((price * i.deposit) / 100);
  const interim = man((price * i.interim) / 100);
  return { deposit, interim, perRound: man(interim / i.count), balance: price - deposit - interim };
}

const dayMs = 86_400_000;
const toUtc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d || 1); };

/**
 * 이자후불제: 회차마다 대출이 실행된 날부터 입주 시작(입주예정월 1일로 가정) 전날까지 쌓인 이자를
 * 입주 때 한꺼번에 낸다. 단리·일할(연 365일) 계산.
 */
export function afterInterest(price: number, i: Pick<Interim, 'interim' | 'count' | 'dates'>, moveIn: string, ratePct: number): number {
  const per = (price * i.interim) / 100 / i.count;
  const end = toUtc(moveIn);
  const sum = i.dates.reduce((s, d) => s + (per * ratePct) / 100 * Math.max(0, (end - toUtc(d)) / dayMs) / 365, 0);
  return man(sum);
}

/** 전용면적 → 평 (공급면적 아님) */
export const pyeong = (m2: number) => Math.round((m2 / 3.3058) * 10) / 10;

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
/** '2027-05-19' → '27.05' */
export const ymShort = (s: string) => `${s.slice(2, 4)}.${s.slice(5, 7)}`;
