// 데이터 레이어 (GUIDE.md 12장). JSON을 타입으로 묶고, 빌드할 때 값 형식을 검사한다.
// 값이 없으면 null → 화면에는 "확인 중"(지표) 또는 "취급 없음"(은행 공시) 으로 보인다. 가짜 기본값 금지.
import indicatorsJson from '../data/indicators.json';
import bankRatesJson from '../data/bank-rates.json';
import metaJson from '../data/meta.json';

export type Rate = number | null;

export interface Indicator {
  id: string;
  name: string;
  value: number | null;
  change: number | null;
  announcedAt: string | null;
  label: string;
  source: string;
  sourceUrl: string;
}
export interface Indicators {
  checkedAt: string;
  items: Indicator[];
  cofixTrendNote: string;
  cofixTrend: { month: string; new: Rate; balance: Rate }[];
}

export const TIER_IDS = ['avg', '951-1000', '901-950', '851-900', '801-850', '751-800', '701-750', '651-700', '601-650', '<=600'] as const;
export type TierId = (typeof TIER_IDS)[number];
export const TIER_LABEL: Record<TierId, string> = {
  avg: '전체 평균', '951-1000': '951~1000점', '901-950': '901~950점', '851-900': '851~900점',
  '801-850': '801~850점', '751-800': '751~800점', '701-750': '701~750점', '651-700': '651~700점',
  '601-650': '601~650점', '<=600': '600점 이하',
};

export interface Bank { name: string; rates: Record<TierId, Rate>; avgCreditScore: number | null }
export interface Product { key: 'mortgage' | 'jeonse' | 'credit'; product: string; title: string; banks: Bank[] }
export interface BankRates {
  disclosedAt: string;
  basis: string;
  nextDisclosure: string;
  source: string;
  sourceUrl: string;
  tiers: TierId[];
  products: Product[];
}
export interface Meta { checkedAt: string; nextDisclosures: { id: string; name: string; date: string }[] }

/* ---- 빌드 시 형식 검사: 하나라도 어긋나면 빌드가 멈춘다 ---- */
const fail = (msg: string): never => { throw new Error(`[데이터 검사] ${msg}`); };
const isRate = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 30);
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v);

function check(ind: Indicators, br: BankRates, meta: Meta) {
  if (!isDate(ind.checkedAt)) fail('indicators.checkedAt');
  ind.items.forEach((i) => {
    if (!isRate(i.value)) fail(`지표 ${i.name} 값`);
    if (i.change !== null && typeof i.change !== 'number') fail(`지표 ${i.name} 변동폭`);
    if (i.announcedAt !== null && !isDate(i.announcedAt)) fail(`지표 ${i.name} 발표일`);
    if (!i.source) fail(`지표 ${i.name} 출처 없음`);
  });
  ind.cofixTrend.forEach((p) => { if (!isDate(p.month) || !isRate(p.new) || !isRate(p.balance)) fail(`코픽스 추이 ${p.month}`); });
  if (br.tiers.join() !== TIER_IDS.join()) fail('bank-rates.tiers 순서');
  if (!isDate(br.disclosedAt) || !isDate(br.nextDisclosure)) fail('bank-rates 공시일');
  br.products.forEach((p) => p.banks.forEach((b) => {
    TIER_IDS.forEach((t) => { if (!(t in b.rates) || !isRate(b.rates[t])) fail(`${p.title} ${b.name} ${t}`); });
    if (b.avgCreditScore !== null && (b.avgCreditScore < 300 || b.avgCreditScore > 1000)) fail(`${p.title} ${b.name} 평균 신용점수`);
  }));
  if (!isDate(meta.checkedAt)) fail('meta.checkedAt');
}

export const indicators = indicatorsJson as Indicators;
export const bankRates = bankRatesJson as BankRates;
export const meta = metaJson as Meta;
check(indicators, bankRates, meta);

/* ---- 표시 도우미 ---- */
/** 3.25 → "3.25%", null → "확인 중" */
export const fmtRate = (v: Rate, empty = '확인 중') => (v === null ? empty : `${v.toFixed(2)}%`);
/** "2026-12-03" → "2026년 12월 3일", "2026-11" → "2026년 11월" */
export const fmtDateKo = (d: string | null) => {
  if (!d) return '확인 중';
  const [y, m, day] = d.split('-').map(Number);
  return day ? `${y}년 ${m}월 ${day}일` : `${y}년 ${m}월`;
};
/** "2026-12-03" → "2026.12.03" */
export const fmtDateDot = (d: string | null) => (d ? d.replaceAll('-', '.') : '확인 중');
export const nextOf = (id: string) => meta.nextDisclosures.find((n) => n.id === id)?.date ?? null;
