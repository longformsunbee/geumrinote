// 재건축·재개발 구역 목록.
// 서울·경기·인천: 뱅크아파트 정비사업 추적표(정보몽땅·경기도 온누리·인천 공개 자료, 단계 일자·시공사 포함) → redevelopment.json
// 그 밖의 지역: 국토교통부 전국 도시정비사업 통합 데이터(scripts/fetch-redev-national.py) → redevelopment-national.json
// 조합 전화·이메일·주소는 사이트에 싣지 않는다(추적표에만 있음).
import json from '../data/redevelopment.json';
import nationalJson from '../data/redevelopment-national.json';

export interface RedevDates {
  union: string | null; permit: string | null; builderPick: string | null; mgmt: string | null;
  lenderPick: string | null; relocation: string | null; construction: string | null; completion: string | null;
}
export interface RedevProject {
  id: string; sido: string; gu: string | null; kind: string | null; name: string; lot: string | null;
  stage: string | null; dates: RedevDates; builder: string | null; lender: string | null; nextNeed: string | null;
  sourceUrl: string | null; checkedAt: string | null;
  /** 전국 통합 데이터에만 있음 */
  households?: number | null; operator?: string | null;
}
type Src = { checkedAt: string; source: string; projects: RedevProject[] };
const capital = json as Src;
export const national = nationalJson as Src & { sourceUrl: string };
/** 수도권(추적표) + 그 밖의 지역(전국 통합 데이터) */
export const redev = { capital, national, projects: [...capital.projects, ...national.projects] };
/** 지역 순서: 수도권 → 구역 많은 순 */
export const SIDO_ORDER = ['서울', '경기', '인천', '부산', '대구', '대전', '경남', '광주', '충남', '경북', '전북', '강원', '울산', '충북', '제주', '전남', '세종'];

/** 신청서 종류: 조합원 / 일반분양자 / 조합·추진위 */
export type RedevMode = 'member' | 'buyer' | 'union';

/** 금융 관점 단계: 어떤 대출이 곧 필요한지 */
export type Phase = 'early' | 'permit' | 'move' | 'build' | 'done';
export const PHASE: Record<Phase, { label: string; need: string }> = {
  early: { label: '조합 설립 전후', need: '사업비대출(초기 운영비)' },
  permit: { label: '사업시행인가 전후', need: '사업비대출·이주비 준비' },
  move: { label: '관리처분·이주', need: '이주비대출' },
  build: { label: '착공·분양', need: '중도금대출(일반분양·조합원 분담금)' },
  done: { label: '준공·입주', need: '잔금대출' },
};
export const PHASES = Object.keys(PHASE) as Phase[];

/** 정보몽땅·온누리 단계 이름 → 금융 단계 (모르면 날짜로 판단) */
export function phaseOf(p: Pick<RedevProject, 'stage' | 'dates'>): Phase {
  const s = (p.stage ?? '').replace(/\s/g, '');
  if (/사업시행자지정/.test(s)) return 'early';
  if (/준공|사용승인|이전고시|청산|해산|입주/.test(s)) return 'done';
  if (/착공|분양|공사/.test(s)) return 'build';
  if (/관리처분|이주|철거/.test(s)) return 'move';
  if (/사업시행|사업계획승인|시공사/.test(s)) return 'permit';
  if (/조합설립|추진위|구역지정|정비구역|안전진단|기본계획|정비계획/.test(s)) return 'early';
  const d = p.dates;
  if (d.completion) return 'done';
  if (d.construction) return 'build';
  if (d.mgmt || d.relocation) return 'move';
  if (d.permit) return 'permit';
  return 'early';
}

/** 검색용: 공백·괄호·기호를 빼고 소문자로 */
export const normR = (s: string) => s.toLowerCase().replace(/[\s()·\-_.,]/g, '');

/** 표시용 이름: 끝의 '정비사업조합'·'정비사업'·'조합'을 뗀다 (예: 개포1동주공아파트 주택재건축정비사업조합 → 개포1동주공아파트 주택재건축) */
export const shortName = (n: string) => n.trim().replace(/\s*정비사업(조합)?$/, '').replace(/\s*조합$/, '').trim() || n.trim();
