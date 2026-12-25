// 계산 엔진 (GUIDE.md 11장). 화면과 분리된 순수 함수만 둔다 → vitest로 검증(11-10 T1~T8).
// 금리는 "연 %" 숫자(4.95)로 받는다. 금액은 원 단위 숫자.

export type Method = 'eq' | 'pr' | 'bl'; // 원리금균등 · 원금균등 · 만기일시
export const METHOD_LABEL: Record<Method, string> = { eq: '원리금균등', pr: '원금균등', bl: '만기일시' };

/** 원리금균등 월 납입액. M = P·r(1+r)^n / ((1+r)^n − 1). 금리 0이면 P/n */
export function pmt(P: number, ratePct: number, n: number): number {
  if (n <= 0) return 0;
  const r = ratePct / 1200;
  if (r === 0) return P / n;
  const f = Math.pow(1 + r, n);
  return (P * r * f) / (f - 1);
}

/** 원리금균등 역산: 월 납입액 A_m을 만드는 원금. P = A·((1+r)^n − 1)/(r(1+r)^n) */
export function principalFromPayment(monthly: number, ratePct: number, n: number): number {
  if (n <= 0 || monthly <= 0) return 0;
  const r = ratePct / 1200;
  if (r === 0) return monthly * n;
  const f = Math.pow(1 + r, n);
  return (monthly * (f - 1)) / (r * f);
}

export interface Schedule {
  method: Method;
  grace: number;
  /** 거치 중 월 납입(이자만). 거치 없으면 null */
  graceMonthly: number | null;
  /** 상환 첫 달(거치 끝난 뒤 첫 달) 납입액 */
  first: number;
  last: number;
  totalInterest: number;
  total: number;
  /** 0년, 1년 후, 2년 후 … 마지막 달의 남은 원금 */
  yearBalances: number[];
}

/**
 * 상환 스케줄. n = 전체 개월 수, grace = 거치 개월 수(그 동안 이자만, 이후 n−grace개월 분할).
 * 만기일시는 거치 개념이 없으므로 grace를 무시한다.
 */
export function schedule(P: number, ratePct: number, n: number, method: Method, grace = 0): Schedule {
  const r = ratePct / 1200;
  const g = method === 'bl' ? 0 : Math.max(0, Math.min(Math.floor(grace), n - 1));
  const m = n - g; // 분할 상환 개월 수
  const A = pmt(P, ratePct, m);
  let b = P, first = 0, last = 0, ti = 0;
  const bal: number[] = [P];
  for (let k = 1; k <= n; k++) {
    const it = b * r;
    let p: number;
    if (k <= g) p = 0;
    else if (method === 'eq') p = A - it;
    else if (method === 'pr') p = P / m;
    else p = k === n ? b : 0;
    const pay = p + it;
    if (k === g + 1) first = pay;
    if (k === n) last = pay;
    ti += it;
    b -= p;
    if (k % 12 === 0 || k === n) bal.push(Math.max(0, b));
  }
  return {
    method, grace: g, graceMonthly: g > 0 ? P * r : null,
    first, last, totalInterest: ti, total: P + ti, yearBalances: bal,
  };
}

/* ---------------- 중도상환수수료 · 단기상환 총비용 (11-7, 11-8) ---------------- */
export type Exemption = 'none' | 'annual10' | 'half';
export const EXEMPTION_LABEL: Record<Exemption, string> = {
  none: '면제 없음', annual10: '매년 잔액 10% 이내 면제', half: '기간 내 수수료 50% 면제',
};

export interface PrepayInput {
  /** 상환 금액(전액 상환이면 대출 잔액) */
  amount: number;
  /** 면제 기준이 되는 잔액(연 10% 면제 계산용). 생략하면 amount */
  balance?: number;
  feeRatePct: number;
  elapsedMonths: number;
  /** 수수료 기준기간(보통 36개월) */
  periodMonths?: number;
  exemption: Exemption;
}

/** 중도상환수수료 = 과금대상 × 수수료율 × (1 − 경과/기준기간). 원 단위 그대로(반올림 전) */
export function prepayFee({ amount, balance, feeRatePct, elapsedMonths, periodMonths = 36, exemption }: PrepayInput): number {
  if (periodMonths <= 0 || elapsedMonths >= periodMonths) return 0;
  const base = exemption === 'annual10' ? Math.max(0, amount - (balance ?? amount) * 0.1) : amount;
  const remain = 1 - Math.max(0, elapsedMonths) / periodMonths;
  const fee = base * (feeRatePct / 100) * remain;
  return exemption === 'half' ? fee * 0.5 : fee;
}

/** 100원 단위 반올림. 부동소수점 오차(6,955,549.999…)를 막으려고 원 단위로 먼저 반올림한다 */
export const round100 = (v: number) => Math.round(Math.round(v) / 100) * 100;

export interface ShortTermResult { interest: number; fee: number; total: number; totalRounded: number }
/** m개월 이자만 내다 전액 상환할 때 총비용 = P·R/12·m + 수수료(m) */
export function shortTermCost(P: number, ratePct: number, months: number, fee: Omit<PrepayInput, 'amount' | 'elapsedMonths'>): ShortTermResult {
  const interest = P * (ratePct / 1200) * months;
  const f = prepayFee({ ...fee, amount: P, elapsedMonths: months });
  const total = interest + f;
  return { interest, fee: f, total, totalRounded: round100(total) };
}

/* ---------------- 갈아타기 손익 (11-9) ---------------- */
export interface RefiInput {
  balance: number;
  oldRatePct: number;
  newRatePct: number;
  months: number;
  feeRatePct: number;
  elapsedMonths: number;
  /** 수수료 면제(부과) 기간, 보통 36개월 */
  periodMonths: number;
  otherCosts: number;
  method?: Method;
  /** 중도상환수수료 면제 조건(없으면 면제 없음) */
  exemption?: Exemption;
}
export interface RefiResult {
  oldMonthly: number;
  newMonthly: number;
  /** 월 납입 차이(+면 줄어듦) */
  monthlySave: number;
  interestSave: number;
  fee: number;
  cost: number;
  net: number;
  /** 손익분기 개월. 이득이 없으면 null */
  breakEven: number | null;
  feeFreeIn: number;
}
export function refinance(i: RefiInput): RefiResult {
  const m = i.method ?? 'eq';
  const o = schedule(i.balance, i.oldRatePct, i.months, m);
  const nw = schedule(i.balance, i.newRatePct, i.months, m);
  const fee = prepayFee({ amount: i.balance, feeRatePct: i.feeRatePct, elapsedMonths: i.elapsedMonths, periodMonths: i.periodMonths, exemption: i.exemption ?? 'none' });
  const cost = fee + i.otherCosts;
  const monthlySave = o.first - nw.first;
  const interestSave = o.totalInterest - nw.totalInterest;
  const net = interestSave - cost;
  // 손익분기: 첫 달 이자 차이 기준(원리금균등이면 월 납입 차이와 같은 방향)
  const save1 = m === 'eq' ? monthlySave : i.balance * (i.oldRatePct - i.newRatePct) / 1200;
  const breakEven = save1 > 0 ? Math.ceil(cost / save1) : null;
  return { oldMonthly: o.first, newMonthly: nw.first, monthlySave, interestSave, fee, cost, net, breakEven, feeFreeIn: Math.max(0, i.periodMonths - i.elapsedMonths) };
}

/* ---------------- 한도 (11-6) ---------------- */
export type Zone = 'reg' | 'non';        // 규제지역 / 비규제지역
export type Area = 'cap' | 'loc';        // 수도권 / 지방
export type Holding = 'none' | 'first' | 'cond' | 'one' | 'multi';
export type Sector = 'bank' | 'nonBank';

export const HOLDING_LABEL: Record<Holding, string> = {
  none: '무주택', first: '생애최초 구입', cond: '1주택 처분조건', one: '1주택 추가구입', multi: '다주택',
};

/** regulation.json 모양. 값이 null이면 "확인 중" → 계산하지 않는다 */
export interface Regulation {
  checkedAt: string;
  sources: { title: string; date: string; url?: string }[];
  ltv: {
    noHome: { regulated: number | null; other: number | null };
    /** otherCap: 지방 생애최초 80%로 빌릴 수 있는 최대 금액 (은행업감독규정 별표6 제2호 바목) */
    firstHome: { strict: number | null; other: number | null; otherCap: number | null };
    additional: { strict: number | null; other: number | null };
  };
  priceCaps: { maxPrice: number | null; cap: number | null }[];
  dsrCap: { bank: number | null; nonBank: number | null };
  stress: {
    strict: { value: number | null; validUntil: string | null; note: string };
    local: { value: number | null; validUntil: string | null; note: string };
  };
  maxTermYearsStrict: number | null;
  /** 금리 유형별 스트레스 금리 반영 비율(%) — src/lib/dsr.ts */
  stressShare: { strict: { mix: number[]; cyc: number[] }; local: { mix: number[]; cyc: number[] } };
}

/** 집값 구간에 따라 다른 한도 / 집값과 상관없이 정해진 한도 */
export type CapName = '주택가격별 한도' | '총액 한도';

export interface Rule {
  ltv: number | null;
  why: string;
  cap: number | null;      // 주택가격별 대출 총액 상한(없으면 null)
  capTxt: string;
  capName: CapName;
  dsr: number | null;
  stress: number | null;
  stressNote: string;
  maxYears: number | null;
  strict: boolean;
  /** 소득 기준(DSR·DTI) 규제 대상이 아님: LTV와 총액 한도로만 계산한다 (신축 잔금대출의 옛 기준일) */
  noDsr?: boolean;
}

/** 유효기간이 지난 값은 null로 본다 (today: "YYYY-MM-DD") */
const valid = (v: { value: number | null; validUntil: string | null }, today: string) =>
  v.validUntil && today > v.validUntil ? null : v.value;

/** 조건 → 적용 규제값 (legacy limitRule()과 같은 결과, 지방 생애최초 6억원만 2026-12-25 추가).
    price = 가격 구간을 나누는 시가, value = LTV를 곱할 담보 가치(생략하면 price) */
/** 비규제지역(지방, 2025.6.27까지는 수도권도)의 처분조건: 은행업감독규정 별표6 제2호 바목(3) · 금융위 6·27 보도자료 표 주1 */
export const SELL_PROOF = '기존 주택을 파는 계약을 맺고 계약금을 받은 사실을 증명하면 무주택자와 같은 비율이 적용됩니다. 2년 안에 처분하는 약정으로 대신하는 은행도 있습니다. ';

export function limitRule(reg: Regulation, c: { zone: Zone; area: Area; holding: Holding; sector: Sector; price: number; value?: number }, today: string): Rule {
  const regulated = c.zone === 'reg';
  const strict = regulated || c.area === 'cap';
  const h = c.holding;
  let ltv: number | null, why: string;
  if (h === 'none' || h === 'cond') {
    ltv = regulated ? reg.ltv.noHome.regulated : reg.ltv.noHome.other;
    why = (h === 'cond' ? (strict ? '기존 주택을 6개월 안에 처분하는 조건이면 무주택자와 같은 비율이 적용됩니다. ' : SELL_PROOF) : '') + (regulated ? '규제지역' : '비규제지역') + ` LTV ${ltv ?? '확인 중'}${ltv === null ? '' : '%'}`;
  } else if (h === 'first') {
    ltv = strict ? reg.ltv.firstHome.strict : reg.ltv.firstHome.other;
    why = strict ? `생애최초 구입은 수도권·규제지역 LTV ${ltv ?? '확인 중'}${ltv === null ? '' : '%'} (6개월 내 전입 의무)` : `생애최초 구입은 지방(비규제) LTV ${ltv ?? '확인 중'}${ltv === null ? '' : '%'}`;
  } else {
    ltv = strict ? reg.ltv.additional.strict : reg.ltv.additional.other;
    const who = h === 'multi' ? '다주택자' : '처분하지 않는 1주택자';
    why = strict
      ? (ltv === 0 ? `수도권·규제지역에서 ${who}의 추가 주택 구입 주담대는 금지(LTV 0%)` : `수도권·규제지역 ${who} LTV ${ltv ?? '확인 중'}`)
      : `지방 비규제지역 ${h === 'multi' ? '다주택자' : '1주택자 추가 구입'} LTV ${ltv ?? '확인 중'}${ltv === null ? '' : '%'}`;
  }
  let cap: number | null = null, capTxt = '', capName: CapName = '주택가격별 한도';
  // 지방 생애최초 80%는 최대 6억원. 일반 LTV(70%)로 6억원보다 더 나오면 일반 LTV로 본다
  const fcap = reg.ltv.firstHome.otherCap, plain = reg.ltv.noHome.other;
  if (h === 'first' && !strict && ltv !== null && fcap !== null) {
    if (plain !== null && ((c.value ?? c.price) * plain) / 100 > fcap) {
      why = `생애최초 LTV ${ltv}%는 최대 ${manwon(fcap)}이라, 더 많이 나오는 일반 LTV ${plain}%로 계산했습니다.`;
      ltv = plain;
    } else { cap = fcap; capName = '총액 한도'; capTxt = `생애최초 LTV ${ltv}%는 최대 ${manwon(fcap)}`; }
  }
  if (strict && ltv !== null && ltv > 0) {
    const row = reg.priceCaps.find((p) => p.maxPrice === null || c.price <= p.maxPrice);
    const idx = row ? reg.priceCaps.indexOf(row) : -1;
    if (row && row.cap !== null) {
      cap = row.cap;
      const lo = idx > 0 ? reg.priceCaps[idx - 1].maxPrice : null;
      const range = row.maxPrice === null ? `${manwon(lo ?? 0)} 초과` : lo === null ? `${manwon(row.maxPrice)} 이하` : `${manwon(lo).replace(/원$/, '')}~${manwon(row.maxPrice)}`;
      capTxt = `수도권·규제지역 시가 ${range} 주택은 최대 ${manwon(cap)}`;
    }
  }
  const st = strict ? reg.stress.strict : reg.stress.local;
  const stress = valid(st, today);
  return {
    ltv, why, cap, capTxt, capName,
    dsr: c.sector === 'bank' ? reg.dsrCap.bank : reg.dsrCap.nonBank,
    stress, stressNote: st.note,
    maxYears: strict ? reg.maxTermYearsStrict : null,
    strict,
  };
}

export interface LimitInput {
  price: number;
  income: number;
  /** 기존 대출 연간 원리금 */
  existingAnnual: number;
  ratePct: number;
  years: number;
  /** 사용자가 고친 스트레스 금리(%p). 없으면 규칙 값 */
  stress?: number | null;
}
export type LimitResult =
  | { ok: false; missing: string[] }
  | {
      ok: true; years: number; n: number;
      ltvAmount: number; byLtv: number; byDsr: number; limit: number; monthly: number;
      binding: 'LTV' | CapName | 'DSR'; stress: number;
    };

export function calcLimit(rule: Rule, i: LimitInput): LimitResult {
  const stress = i.stress ?? rule.stress;
  const missing: string[] = [];
  if (rule.ltv === null) missing.push('LTV');
  if (rule.dsr === null) missing.push('DSR 상한');
  if (stress === null || stress === undefined) missing.push('스트레스 금리');
  if (missing.length || rule.ltv === null || rule.dsr === null || stress == null) return { ok: false, missing };
  const years = rule.maxYears ? Math.min(i.years, rule.maxYears) : i.years;
  const n = Math.round(years * 12);
  if (n <= 0) return { ok: false, missing: ['기간'] };
  const ltvAmount = (i.price * rule.ltv) / 100;
  const byLtv = Math.min(ltvAmount, rule.cap ?? Infinity);
  const room = (i.income * rule.dsr) / 100 - i.existingAnnual;
  const f = pmt(1, i.ratePct + stress, n) * 12;
  const byDsr = rule.noDsr ? Infinity : room > 0 ? room / f : 0;
  const limit = Math.max(0, Math.min(byLtv, byDsr));
  const binding = rule.ltv === 0 ? 'LTV' : byLtv <= byDsr ? (rule.cap !== null && ltvAmount > rule.cap ? rule.capName : 'LTV') : 'DSR';
  return { ok: true, years, n, ltvAmount, byLtv, byDsr, limit, monthly: pmt(limit, i.ratePct, n), binding, stress };
}

/* ---------------- 담보 가치 (KB시세) ---------------- */
/** KB시세(일반평균가) 확인용 KB부동산 주소 */
export const KB_LAND_URL = 'https://kbland.kr';

export interface Collateral {
  /** LTV를 곱할 담보 가치 */
  value: number;
  /** 주택가격별 한도 구간을 나눌 시가 (KB시세가 있으면 KB시세) */
  market: number;
  /** 담보 가치가 어느 값에서 나왔나 */
  basis: 'kb' | 'price';
  kbKnown: boolean;
}

/** 은행은 집을 살 때 매매가와 KB시세 중 낮은 값을 담보 가치로 본다.
    KB시세를 모르면(0·없음) 입력한 주택 가격으로 계산하고 kbKnown=false로 알린다. */
export function collateral(price: number, kb?: number | null): Collateral {
  if (!kb || kb <= 0) return { value: price, market: price, basis: 'price', kbKnown: false };
  return { value: Math.min(price, kb), market: kb, basis: kb < price ? 'kb' : 'price', kbKnown: true };
}

/* ---------------- 표시 도우미 ---------------- */
/** 1601310.4 → "1,601,310원" */
export const won = (v: number) => `${Math.round(v).toLocaleString('ko-KR')}원`;
/** 만 단위 반올림 억/만 표기: 276471598 → "2억 7,647만원" */
export function manwon(v: number): string {
  const sign = v < 0 ? '−' : '';
  const m = Math.round(Math.abs(v) / 10000);
  const eok = Math.floor(m / 10000), rest = m % 10000;
  const s = ((eok ? `${eok}억 ` : '') + (rest ? `${rest.toLocaleString('ko-KR')}만` : '')).trim();
  return s ? `${sign}${s}원` : '0원';
}
/** 입력 미리보기용: 반올림하지 않고 원 단위까지. 584500000 → "5억 8,450만원", 1500 → "1,500원" */
export function koreanAmount(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0원';
  const n = Math.floor(v);
  const eok = Math.floor(n / 1e8), man = Math.floor((n % 1e8) / 1e4), one = n % 1e4;
  const parts = [eok ? `${eok.toLocaleString('ko-KR')}억` : '', man ? `${man.toLocaleString('ko-KR')}만` : '', one ? one.toLocaleString('ko-KR') : ''].filter(Boolean);
  return `${parts.join(' ')}원`;
}
