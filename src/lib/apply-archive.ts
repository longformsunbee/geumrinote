// 최근 12개월 청약 단지 목록 (청약홈 API, scripts/fetch-apply-archive.mjs 로 갱신).
// 중도금 은행은 계약 뒤 몇 달 지나 정해지므로, 지난 단지 당첨자도 /apply/ 에서 자기 단지를 찾을 수 있게 한다.
// 중도금 회차·이자 조건 같은 공고문 세부 내용은 apply-week.json(이번 주 단지)에만 있다.
import archiveJson from '../data/apply-archive.json';
import { applyWeek } from './apply';

export interface Archived {
  id: string; name: string; kind: 'public' | 'private'; region: string; address: string; households: number | null;
  noticeDate: string; receiptFrom: string | null; winnerDate: string | null; contractFrom: string | null; moveIn: string | null;
  builder: string | null; developer: string | null; noticeUrl: string;
}
export interface Archive { checkedAt: string; from: string; source: string; sourceUrl: string; complexes: Archived[] }
export const archive = archiveJson as Archive;

/** 이번 주 상세 카드가 있는 단지 id */
export const weekIds = new Set(applyWeek.complexes.map((c) => c.id));

export type Stage = 'subscribe' | 'contract' | 'interim';
/** 오늘(YYYY-MM-DD) 기준 단계: 청약 진행 중 → 계약 예정 → 계약 뒤(중도금 은행 정하는 시기) */
export function stageOf(c: Pick<Archived, 'winnerDate' | 'contractFrom'>, today: string): Stage {
  if (c.winnerDate && c.winnerDate >= today) return 'subscribe';
  if (c.contractFrom && c.contractFrom > today) return 'contract';
  return 'interim';
}
export const STAGE_LABEL: Record<Stage, string> = {
  subscribe: '청약 진행 중',
  contract: '계약 예정',
  interim: '중도금 은행 확인 중',
};

/** 검색용: 공백·괄호를 빼고 소문자로 */
export const norm = (s: string) => s.toLowerCase().replace(/[\s()·\-_.,]/g, '');

/** 신청서 단지 목록: 지역별로 묶고 지역 안에서는 이름순 */
export function groupedByRegion(list: Pick<Archived, 'id' | 'name' | 'region'>[]) {
  const m = new Map<string, { id: string; name: string }[]>();
  for (const c of list) { const g = m.get(c.region) ?? []; g.push({ id: c.id, name: c.name }); m.set(c.region, g); }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([region, items]) => ({ region, items: items.sort((a, b) => a.name.localeCompare(b.name, 'ko')) }));
}
