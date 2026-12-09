// 사업자금(아파트·주택이 아닌 부동산) — 기관별 담보비율로 본 예상 한도 (2026-12-09 운영자 요청)
// - 기관 A(농협): 기관 기준표(세부 품목 × 시·군·구)의 담보인정비율을 감정가에 곱한다. 비율 숫자는 화면에 보이지 않는다.
// - 기관 B(신협·새마을금고): 세부 품목·시·군·구의 최근 6개월 경락률로 담보비율(60·70·80%)을 정한다.
import table from '../data/coop-ltv.json';
import { sgg, SGG_UNK, kindOf, type CatSum } from './sgg';
import { floorMan } from './bizloan';
import { nearRatio } from './auction';

interface LtvTable { basis: string; items: string[]; regions: Record<string, Record<string, number[]>> }
const ltv = table as LtvTable;

/** 세부 품목 코드 → 기관 기준표 행 */
export const ITEM_ROW: Record<string, number> = {
  'ot-biz': 0, 'ot-home': 1, 'st-apt': 2, 'st-mix': 3, 'st-etc': 4, 'fa-office': 5, lodging: 6, 'fa-medical': 7, 'fa-relig': 8,
  'fa-agri': 9, 'fc-factory': 10, kic: 11, 'fc-store': 12, 'fa-gas': 13, 'fa-sauna': 14, 'fa-special': 15,
  'ld-bare': 16, 'ld-misc': 17, 'ld-farm': 18, 'ld-ranch': 19, 'ld-forest': 20, 'ld-etc': 21,
};
/** 종류(ct)+세부 품목(cd) → 품목 코드. 숙박시설·지식산업센터는 세부 품목이 하나뿐 */
export const itemOf = (ct: string, cd?: string) => (ct === 'lodging' || ct === 'kic' ? ct : cd ?? '');

/* ---------------- 기관 A: 기준표 ---------------- */
export interface TableRatio { ratio: number; assumed: boolean }
/** 기준표(2026-05)보다 뒤에 바뀐 구 이름 → 기준표 칸 (인천 2026.7 행정체제 개편). 여러 칸이면 낮은 쪽 */
const TABLE_ALIAS: Record<string, Record<string, string[]>> = {
  incheon: { 제물포구: ['중구', '동구'], 영종구: ['중구'], 서해구: ['서구'], 검단구: ['서구'] },
};
/** 기준표 비율. 표에 없는 지역·품목이면 null, 시·군·구를 모르면 그 시·도에서 가장 낮은 비율(assumed) */
export function tableRatio(sido: string, name: string | undefined, item: string): TableRatio | null {
  const row = ITEM_ROW[item];
  const cols = ltv.regions[sido];
  if (row === undefined || !cols) return null;
  const pick = (k: string) => cols[k]?.[row];
  if (name && name !== SGG_UNK) {
    const alias = TABLE_ALIAS[sido]?.[name]?.map(pick).filter((n): n is number => typeof n === 'number');
    if (alias?.length) return { ratio: Math.min(...alias), assumed: false };
    const direct = pick(name) ?? pick(kindOf(sido, name) === 'gun' ? 'gun' : 'si') ?? pick('all');
    if (direct !== undefined) return { ratio: direct, assumed: false };
  }
  const all = Object.values(cols).map((c) => c[row]).filter((n) => typeof n === 'number');
  return all.length ? { ratio: Math.min(...all), assumed: true } : null;
}

/* ---------------- 기관 B: 경락률 ---------------- */
export const MIN_SOLD_SGG = 20;
/** 세부 품목 → 법원 통계 분류 (앞에서부터, 매각 건수가 적으면 다음 분류) */
const CHAIN: Record<string, string[]> = {
  officetel: ['officetel', 'commercial'], store: ['store', 'neighborhood', 'commercial'], shop: ['neighborhood', 'store', 'commercial'],
  bldg: ['bldgetc', 'commercial'], lot: ['lot', 'land'], forest: ['forest', 'land'], farm: ['farm', 'land'], landetc: ['landetc', 'land'],
};
const ITEM_CHAIN: Record<string, keyof typeof CHAIN> = {
  'ot-biz': 'officetel', 'ot-home': 'officetel', 'st-apt': 'store', 'st-mix': 'store', 'st-etc': 'shop',
  'ld-bare': 'lot', 'ld-forest': 'forest', 'ld-farm': 'farm', 'ld-ranch': 'farm', 'ld-misc': 'landetc', 'ld-etc': 'landetc',
};
export const CAT_LABEL: Record<string, string> = {
  officetel: '오피스텔', store: '상가', neighborhood: '근린시설', bldgetc: '그 밖의 건물(공장·숙박·업무시설 등)', commercial: '상가·오피스텔·근린시설 전체',
  lot: '대지', forest: '임야', farm: '전·답', landetc: '그 밖의 토지', land: '토지 전체',
};
const sum = (list: (CatSum | undefined)[]): CatSum => list.reduce<CatSum>((t, c) => (c ? { s: t.s + c.s, a: t.a + c.a, p: t.p + c.p } : t), { s: 0, a: 0, p: 0 });

export interface AuctionPick { rate: number; sold: number; cat: string; label: string; area: string; level: 'sgg' | 'sido'; ratio: 60 | 70 | 80 }
/** 시·군·구 → 시·도 순서로, 같은 분류에서 매각 건수가 충분한 숫자를 고른다 */
export function auctionPick(sido: string, name: string | undefined, item: string, sidoLabel: string): AuctionPick | null {
  const region = sgg.regions[sido];
  if (!region) return null;
  const chain = CHAIN[ITEM_CHAIN[item] ?? 'bldg'];
  for (const cat of chain) {
    const tries: [CatSum, 'sgg' | 'sido'][] = [];
    if (name && name !== SGG_UNK && region[name]) tries.push([sum([region[name].cats[cat]]), 'sgg']);
    tries.push([sum(Object.values(region).map((e) => e.cats[cat])), 'sido']);
    for (const [c, level] of tries) {
      if (c.s >= MIN_SOLD_SGG && c.a > 0) {
        const rate = Math.round((c.p / c.a) * 1000) / 10;
        return { rate, sold: c.s, cat, label: CAT_LABEL[cat], area: level === 'sgg' ? `${sidoLabel} ${name}` : sidoLabel, level, ratio: nearRatio(rate) };
      }
    }
  }
  return null;
}

/** 감정가 × 비율 − 기존 대출 − 최우선변제금 */
export function limitAt(o: { basis: number; ratio: number; existing: number; deduct: number }) {
  const gross = floorMan((o.basis * o.ratio) / 100);
  return { gross, available: Math.max(0, gross - o.existing - o.deduct) };
}
