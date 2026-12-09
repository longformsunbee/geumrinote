// 시·군·구 목록과 시·군·구별 경락률 자료 (법원경매 용도별 매각통계, scripts/fetch-auction-sgg.py 가 매달 갱신)
import sggData from '../data/auction-sgg.json';

export interface CatSum { s: number; a: number; p: number }
interface SggEntry { kind: 'gu' | 'si' | 'gun'; cats: Record<string, CatSum> }
interface SggData { checkedAt: string; source: string; period: { from: string; to: string }; regions: Record<string, Record<string, SggEntry>> }
export const sgg = sggData as SggData;

export const SGG_UNK = 'unk';
/** 시·군·구 선택지 (6개월 동안 경매가 있던 곳, 가나다순) */
export const sggOptions = (sido: string): { v: string; label: string }[] =>
  Object.keys(sgg.regions[sido] ?? {}).sort((x, y) => x.localeCompare(y, 'ko')).map((n) => ({ v: n, label: n }));
export const allSggOptions = () => [...new Set(Object.values(sgg.regions).flatMap((r) => Object.keys(r)))].map((n) => ({ v: n, label: n }));
export const kindOf = (sido: string, name: string) => sgg.regions[sido]?.[name]?.kind ?? (name.endsWith('군') ? 'gun' : name.endsWith('구') ? 'gu' : 'si');
