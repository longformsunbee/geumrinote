// 사장님 대출 갈아타기 손익 (/tools/biz-refinance/). 화면과 분리해 테스트한다.
// 2026-12-12 조사: 사장님 질문은 "갈아타면 정말 이득인가", "여러 곳 받은 걸 하나로 묶으면?"에 몰려 있다.
// 정부 온라인 갈아타기는 신용대출만 다루므로 담보·보증서 대출과 여러 건 묶기를 같이 계산한다.
// - 보증료는 보증잔액에 매년 붙는 비용이라 금리에 더해 같은 방식으로 계산한다(근사).
// - 중도상환수수료율은 사용자가 지금 적용되는 비율을 넣는다(남은 기간 비례 감면은 반영된 값).
import { schedule } from './calc';

export type BizMethod = 'bl' | 'eq'; // 만기일시 · 원리금균등

export interface OldLoan {
  balance: number;
  ratePct: number;
  /** 연 보증료율(%) — 보증서 대출이 아니면 0 */
  guaranteePct: number;
  months: number;
  /** 지금 갚으면 적용되는 중도상환수수료율(%) */
  feePct: number;
}

export interface BizRefiInput {
  loans: OldLoan[];
  method: BizMethod;
  newRatePct: number;
  newGuaranteePct: number;
  newMonths: number;
  /** 인지세·설정비 등 새 대출 비용(원) */
  otherCosts: number;
}

export interface LoanRow {
  balance: number;
  ratePct: number;
  guaranteePct: number;
  months: number;
  /** 첫 달 납입(이자·보증료 포함) */
  monthly: number;
  interest: number;
  guarantee: number;
  fee: number;
}

export interface BizRefiResult {
  old: LoanRow[];
  next: LoanRow;
  /** 묶어서 갈아탈 원금 합계 */
  principal: number;
  /** 잔액 가중 평균 금리(보증료 제외) */
  avgOldRatePct: number;
  /** 첫 달 이자+보증료 차이(+면 줄어듦) */
  monthlyCostSave: number;
  /** 첫 달 납입액 차이(+면 줄어듦). 기간이 달라지면 이자 차이와 다를 수 있다 */
  monthlyPaySave: number;
  /** 남은 기간 이자+보증료 차이 */
  costSave: number;
  fees: number;
  /** 중도상환수수료 + 새 대출 비용 */
  spend: number;
  net: number;
  breakEven: number | null;
  /** 새 대출 기간이 지금 대출 중 가장 긴 남은 기간보다 길다 */
  longer: boolean;
}

function row(balance: number, ratePct: number, guaranteePct: number, months: number, method: BizMethod, feePct: number): LoanRow {
  const n = Math.max(1, Math.round(months));
  const base = schedule(balance, ratePct, n, method);
  const eff = schedule(balance, ratePct + guaranteePct, n, method);
  return {
    balance, ratePct, guaranteePct, months: n,
    monthly: eff.first,
    interest: base.totalInterest,
    guarantee: eff.totalInterest - base.totalInterest,
    fee: balance * feePct / 100,
  };
}

export function bizRefinance(i: BizRefiInput): BizRefiResult | null {
  const loans = i.loans.filter((l) => l.balance > 0 && l.months > 0);
  if (!loans.length || i.newMonths <= 0) return null;
  const old = loans.map((l) => row(l.balance, l.ratePct, l.guaranteePct, l.months, i.method, l.feePct));
  const principal = loans.reduce((s, l) => s + l.balance, 0);
  const next = row(principal, i.newRatePct, i.newGuaranteePct, i.newMonths, i.method, 0);
  const oldCost = old.reduce((s, r) => s + r.interest + r.guarantee, 0);
  const newCost = next.interest + next.guarantee;
  const fees = old.reduce((s, r) => s + r.fee, 0);
  const spend = fees + i.otherCosts;
  const costSave = oldCost - newCost;
  const net = costSave - spend;
  // 본전 시점은 첫 달 이자+보증료 차이로 본다(기간이 늘어 월 납입이 줄어든 몫은 절약이 아니다)
  const monthlyCostSave = loans.reduce((s, l) => s + l.balance * (l.ratePct + l.guaranteePct) / 1200, 0)
    - principal * (i.newRatePct + i.newGuaranteePct) / 1200;
  const monthlyPaySave = old.reduce((s, r) => s + r.monthly, 0) - next.monthly;
  const breakEven = monthlyCostSave > 0 && net > 0 ? Math.ceil(spend / monthlyCostSave) : null;
  return {
    old, next, principal,
    avgOldRatePct: loans.reduce((s, l) => s + l.balance * l.ratePct, 0) / principal,
    monthlyCostSave, monthlyPaySave, costSave, fees, spend, net, breakEven,
    longer: next.months > Math.max(...old.map((r) => r.months)),
  };
}
