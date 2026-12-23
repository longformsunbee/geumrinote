// DSR 세부 규칙 (한도 계산기): 금리 유형별 스트레스 금리 반영 비율 · 기존 대출의 1년 원리금 산정.
// 수치는 src/data/regulation.json 의 stressShare · debtYears 에 있다.
// 근거: 금융위 2026.12.10 가계부채 점검회의 <표1>·<표2>(27년 상반기), 2021.10.26 가계부채 관리 강화방안(신용 5년·비주택 8년·카드론 약정만기),
//       감독업무시행세칙 DSR 부채산정 표(중도금·이주비 25년, 전세 이자만, 할부·리스 향후 1년 실제 상환액)
import { pmt } from './calc';

export type RateType = 'var' | 'mix' | 'cyc' | 'fix';
export const RATE_TYPE_LABEL: Record<RateType, string> = { var: '변동형', mix: '혼합형', cyc: '주기형', fix: '고정형' };

/** [만기의 30% 미만, 30~50%, 50~70%, 70% 이상] 반영 비율(%) */
type ShareRow = number[];
export interface StressShare { strict: { mix: ShareRow; cyc: ShareRow }; local: { mix: ShareRow; cyc: ShareRow } }

/** 금리 유형에 따라 스트레스 금리를 몇 % 반영하나. 고정(변동) 주기가 5년 미만이면 변동형과 같다 */
export function stressSharePct(table: StressShare, strict: boolean, type: RateType, fixedYears: number, years: number): number {
  if (type === 'fix') return 0;
  if (type === 'var' || fixedYears < 5 || years <= 0) return 100;
  const r = fixedYears / years;
  return table[strict ? 'strict' : 'local'][type][r < 0.3 ? 0 : r < 0.5 ? 1 : r < 0.7 ? 2 : 3];
}

export type DebtKind = 'mort' | 'credit' | 'creditpay' | 'minus' | 'jeonse' | 'cardloan' | 'install' | 'nonmort' | 'midloan';
export interface DebtYears { credit: number; nonHousing: number; interim: number }

/** actual: 남은 기간 동안 실제 갚는 돈 / years: 원금을 정해진 기간으로 나눔 + 이자 / interest: 이자만 */
export const DEBT_KINDS: { k: DebtKind; label: string; mode: 'actual' | 'years' | 'interest'; y?: keyof DebtYears }[] = [
  { k: 'mort', label: '주택담보대출 (매달 원리금)', mode: 'actual' },
  { k: 'credit', label: '신용대출 · 만기일시', mode: 'years', y: 'credit' },
  { k: 'creditpay', label: '신용대출 · 매달 원금도 갚음', mode: 'actual' },
  { k: 'minus', label: '마이너스통장', mode: 'years', y: 'credit' },
  { k: 'jeonse', label: '전세자금대출', mode: 'interest' },
  { k: 'cardloan', label: '카드론', mode: 'actual' },
  { k: 'install', label: '할부 · 리스', mode: 'actual' },
  { k: 'nonmort', label: '비주택 담보대출 (토지·상가)', mode: 'years', y: 'nonHousing' },
  { k: 'midloan', label: '중도금 · 이주비 대출', mode: 'years', y: 'interim' },
];
export const debtKind = (k: string) => DEBT_KINDS.find((d) => d.k === k);

export interface Debt { kind: DebtKind; balance: number; ratePct: number; yearsLeft: number }
export interface DebtAnnual { annual: number; how: string; missing: string[] }

/** 기존 대출 한 건이 DSR에 1년에 얼마로 잡히나 */
export function debtAnnual(d: Debt, t: DebtYears): DebtAnnual {
  const T = debtKind(d.kind)!;
  const missing: string[] = [];
  if (d.balance <= 0) missing.push(d.kind === 'minus' ? '한도' : '잔액');
  if (d.ratePct <= 0) missing.push('금리');
  if (T.mode === 'actual' && d.yearsLeft <= 0) missing.push('남은 기간');
  if (missing.length) return { annual: 0, how: '', missing };
  const interest = (d.balance * d.ratePct) / 100;
  if (T.mode === 'interest') return { annual: interest, how: '이자만 반영', missing };
  if (T.mode === 'years') return { annual: d.balance / t[T.y!] + interest, how: `원금 ÷ ${t[T.y!]}년 + 이자`, missing };
  if (d.yearsLeft <= 1) return { annual: d.balance + interest * d.yearsLeft, how: '1년 안에 갚는 원금 + 이자', missing };
  return { annual: pmt(d.balance, d.ratePct, Math.round(d.yearsLeft * 12)) * 12, how: `남은 ${d.yearsLeft}년 원리금균등`, missing };
}

/** DSR(%) = (기존 대출 1년 원리금 + 새 대출 1년 원리금) ÷ 연소득 */
export function dsrPct(income: number, existingAnnual: number, amount: number, ratePct: number, months: number): number | null {
  if (income <= 0 || months <= 0) return null;
  return ((existingAnnual + (amount > 0 ? pmt(amount, ratePct, months) * 12 : 0)) / income) * 100;
}

/* ---- 질문형 화면(맞춤 진단·단지별 한도)에서 한 번에 고르는 금리 유형 ---- */
export interface RatePlan { v: string; label: string; desc?: string; short: string; type: RateType; fixedYears: number }
export const RATE_PLANS: RatePlan[] = [
  { v: 'var', label: '변동형', desc: '6개월·1년마다 금리가 바뀜', short: '변동형', type: 'var', fixedYears: 0 },
  { v: 'mix5', label: '5년 고정 후 변동 (혼합형)', short: '5년 혼합형', type: 'mix', fixedYears: 5 },
  { v: 'cyc5', label: '5년마다 금리 변경 (주기형)', short: '5년 주기형', type: 'cyc', fixedYears: 5 },
  { v: 'fix', label: '만기까지 고정', short: '만기 고정형', type: 'fix', fixedYears: 0 },
  { v: 'unk', label: '잘 모르겠어요', desc: '한도가 작게 나오는 변동형으로 계산해요', short: '변동형', type: 'var', fixedYears: 0 },
];
/** 답이 없으면(예전 링크) 변동형으로 본다 */
export const ratePlan = (v: string | undefined): RatePlan => RATE_PLANS.find((p) => p.v === v) ?? RATE_PLANS[0];

/** 실제로 더하는 스트레스 금리(%p) = 규칙 값 × 유형별 비율 */
export const appliedStress = (stress: number | null, sharePct: number): number | null => (stress === null ? null : Math.round(stress * sharePct * 10) / 1000);
/** 고른 금리 유형 → 더하는 스트레스 금리. years는 규제 만기(최장 30년)를 적용한 기간 */
export function planStress(stress: number | null, table: StressShare, strict: boolean, plan: RatePlan, years: number): number | null {
  return appliedStress(stress, stressSharePct(table, strict, plan.type, plan.fixedYears, years));
}
