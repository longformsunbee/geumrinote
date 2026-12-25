// 신축 잔금대출: 입주자모집공고일(조합원은 관리처분인가일) 당시 규정으로 계산한다. 수치는 regulation.json 의 balance.
// 공고 뒤 규제 시행일부터 전매(거래신고일)했으면 강화된 규정 → 공고일과 전매 신고일 중 늦은 날이 기준일.
// 근거: 금융위 6·27 / 10·15 / 2026.6.30 FAQ 경과규정, 금융위 공고 제2026-362호(스트레스 DSR 단계별 경과규정).
import { isDateStr } from './timeline';
import { limitRule, manwon, SELL_PROOF, type Holding, type Regulation, type Rule, type Sector } from './calc';

export type BalRegion = 'g4' | 'seoul' | 'new26' | 'cap' | 'loc';
export const BAL_REGIONS: { v: BalRegion; label: string }[] = [
  { v: 'g4', label: '서울 강남·서초·송파·용산' },
  { v: 'seoul', label: '서울 그 외 구 · 경기 규제지역' },
  { v: 'new26', label: '화성 동탄 · 용인 기흥 · 구리' },
  { v: 'cap', label: '그 외 경기 · 인천' },
  { v: 'loc', label: '지방' },
];
export type BalKind = 'ann' | 'resale' | 'member' | 'mresale';

interface Stage {
  until: string; name: string;
  capBank: number; capNonBank: number; locBank: number; locNonBank: number;
  /** 수도권에 3단계 반영 비율을 쓰나 (지방은 늘 2단계 비율) */
  strictShare: boolean;
  /** 혼합형·주기형 반영 비율을 원문에서 확인했나. 아니면 변동형처럼 모두 더한다 */
  shareKnown: boolean;
}
/** 2022.1.2까지의 차주별 DSR: 비싼 규제지역 주택만 대상. surely = 그 날부터 대상 지역인 것이 확실한 곳 */
interface DsrStep { from: string; overPrice: number; surely: Partial<Record<BalRegion, string>>; zone: string }
export interface BalanceReg {
  supportedFrom: string;
  /** 이 날보다 앞선 기준일에는 그 뒤 완화된 LTV를 적용한다 (완화는 공고일과 관계없이 새 대출에 적용) */
  easedFrom: string;
  dsrOld: { allFrom: string; steps: DsrStep[]; dti: { base: number; first: number } };
  stages: Stage[];
  noCapUntil: string;
  flatCap: { until: string; cap: number };
  regulatedLtvOld: { until: string; ltv: number };
  firstHomeOld: { until: string; ltv: number; cap: number };
  /** 1주택 추가구입·다주택: 2025.6.27까지 규제지역 30%, 그 밖 60% */
  additionalOld: { until: string; regulated: number; other: number };
  /** 서민·실수요자: 규제지역에서 LTV를 더 준다 (부부합산 소득·집값·무주택세대주 모두 충족) */
  smallBuyer: { add: number; maxIncome: number; maxPrice: number };
  regulatedFrom: Record<BalRegion, string | null>;
}

export type Basis = { ok: true; date: string; by: 'ann' | 'resale' } | { ok: false; msg: string };

/** 직접 넣은 날짜: 20250510 · 2025.5.10 · 2025-05-10 · 2025년 5월 10일 → "2025-05-10". 아니면 null */
export function parseDateText(s: string): string | null {
  const t = s.trim();
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(t) ?? /^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/.exec(t);
  if (!m) return null;
  const d = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return isDateStr(d) ? d : null;
}

/** 기준일이 들어가는 스트레스 DSR 단계. 마지막 단계 뒤(지금 규정)면 null */
export const stageOf = (b: BalanceReg, basis: string) => b.stages.find((s) => basis <= s.until) ?? null;
export const stageStress = (s: Stage, capital: boolean, sector: Sector) =>
  capital ? (sector === 'bank' ? s.capBank : s.capNonBank) : (sector === 'bank' ? s.locBank : s.locNonBank);

/** 어느 날의 규정을 쓰나. 날짜는 "YYYY-MM-DD" */
export function balanceBasis(b: BalanceReg, kind: BalKind, ann: string, resale: string, today: string): Basis {
  const member = kind === 'member' || kind === 'mresale';
  const name = member ? '관리처분인가일' : '입주자모집공고일';
  if (!ann) return { ok: false, msg: `${name}을 넣어 주세요.` };
  if (ann > today) return { ok: false, msg: `${name}이 오늘보다 뒤입니다. 날짜를 확인해 주세요.` };
  let date = ann, by: 'ann' | 'resale' = 'ann';
  if (kind === 'resale' || kind === 'mresale') {
    if (!resale) return { ok: false, msg: '전매 거래신고일을 넣어 주세요.' };
    if (resale > today) return { ok: false, msg: '전매 거래신고일이 오늘보다 뒤입니다. 날짜를 확인해 주세요.' };
    if (resale < ann) return { ok: false, msg: `전매 거래신고일이 ${name}보다 앞섭니다. 날짜를 확인해 주세요.` };
    date = resale; by = 'resale';
  }
  if (date < b.supportedFrom) return { ok: false, msg: '2010년보다 앞선 날짜는 계산하지 않습니다. 날짜를 확인해 주세요.' };
  return { ok: true, date, by };
}

export interface BalanceRule extends Rule { strictShare: boolean; shareKnown: boolean; /** 기준일에 규제지역이었나 (2023.1.5 전이면 그 뒤 풀린 상태로 본다) */ regulated: boolean;
  /** 소득 기준: DSR 규제 / DTI 규제 / 둘 다 대상 아님 */ income: 'dsr' | 'dti' | 'none'; incomeNote: string }

/** 기준일의 소득 기준. 2022.1.3부터는 총대출 2억원(7.1부터 1억원) 초과면 모두 DSR */
function incomeRule(b: BalanceReg, region: BalRegion, regulated: boolean, first: boolean, price: number, basis: string): { income: BalanceRule['income']; note: string } {
  if (basis >= b.dsrOld.allFrom) return { income: 'dsr', note: '' };
  const step = [...b.dsrOld.steps].reverse().find((s) => basis >= s.from);
  if (step && price > step.overPrice) {
    const day = step.surely[region];
    const what = `기준일 당시 ${step.zone}의 ${manwon(step.overPrice)} 초과 주택`;
    return { income: 'dsr', note: day && basis >= day ? `${what}은 DSR 규제 대상입니다.` : `${what}은 DSR 규제 대상이라 DSR을 넣어 계산했습니다. 그때 ${step.zone}가 아니었던 곳이면 한도가 더 나올 수 있으니 은행에 확인해 주세요.`.replace('규제지역가', '규제지역이') };
  }
  const head = step ? `기준일 당시에는 ${step.zone}의 ${manwon(step.overPrice)} 초과 주택만 DSR 규제 대상이라 이 조건은 DSR 규제를 받지 않습니다.` : '기준일 당시에는 개인별 DSR 규제가 없었습니다.';
  return regulated
    ? { income: 'dti', note: `${head} 대신 규제지역이라 DTI ${first ? b.dsrOld.dti.first : b.dsrOld.dti.base}%를 적용했습니다. DTI는 다른 대출의 이자만 보므로 기존 대출이 있으면 실제 한도가 조금 더 나올 수 있습니다.` }
    : { income: 'none', note: `${head} 그래서 소득과 관계없이 LTV로만 계산했습니다.` };
}

export function balanceRule(
  reg: Regulation, b: BalanceReg,
  c: { region: BalRegion; holding: Holding; sector: Sector; price: number; value?: number; basis: string }, today: string,
): BalanceRule {
  const from = b.regulatedFrom[c.region];
  const regulated = from !== null && c.basis >= from;
  const capital = c.region !== 'loc';
  const now = limitRule(reg, { zone: regulated ? 'reg' : 'non', area: capital ? 'cap' : 'loc', holding: c.holding, sector: c.sector, price: c.price, value: c.value }, today);
  const r: BalanceRule = { ...now, strictShare: now.strict, shareKnown: true, regulated, income: 'dsr', incomeNote: '' };
  const inc = incomeRule(b, c.region, regulated, c.holding === 'first', c.price, c.basis);
  r.income = inc.income; r.incomeNote = inc.note;
  if (inc.income === 'none') r.noDsr = true;
  if (inc.income === 'dti') r.dsr = c.holding === 'first' ? b.dsrOld.dti.first : b.dsrOld.dti.base;
  const eased = c.basis < b.easedFrom;

  // 스트레스 금리: 기준일이 들어가는 단계 (마지막 단계 뒤는 지금 규정)
  const st = stageOf(b, c.basis);
  if (st) {
    r.stress = stageStress(st, capital, c.sector);
    r.stressNote = st.name;
    r.strictShare = capital && st.strictShare;
    r.shareKnown = st.shareKnown;
  }

  // 지금은 규제지역이지만 기준일에는 아니었던 곳
  const beforeJune = c.basis <= b.noCapUntil;
  const cond = c.holding !== 'cond' ? '' : !beforeJune && capital ? '기존 주택을 6개월 안에 처분하는 조건입니다. ' : regulated ? '기존 주택을 2년 안에 처분하는 조건입니다. ' : SELL_PROOF;
  if (from !== null && !regulated && (c.holding === 'none' || c.holding === 'cond')) r.why = eased ? `${cond}규제지역에서 풀린 뒤의 완화된 규정으로 LTV ${r.ltv}%` : `${cond}기준일에는 규제지역이 아니어서 LTV ${r.ltv}%`;
  else if (cond && beforeJune) r.why = `${cond}${regulated ? '규제지역' : '비규제지역'} LTV ${r.ltv}%`;

  if (beforeJune && (c.holding === 'one' || c.holding === 'multi')) {
    const ltv = regulated ? b.additionalOld.regulated : b.additionalOld.other;
    return { ...r, ltv, cap: null, capTxt: '', maxYears: null,
      why: `${!eased ? '기준일 당시' : regulated ? '2023년 3월에 완화된 규정으로' : '규제지역이 아닌 곳의 규정으로'} ${c.holding === 'multi' ? '다주택자' : '기존 집을 계속 갖는 1주택자'}도 ${regulated ? '규제지역' : '비규제지역'} LTV ${ltv}%까지 가능` };
  }
  if (!capital) return r;

  // 무주택·처분조건: 규제지역 LTV는 2025.9.7까지 50%
  if (regulated && c.basis <= b.regulatedLtvOld.until && (c.holding === 'none' || c.holding === 'cond')) {
    r.ltv = b.regulatedLtvOld.ltv;
    r.why = `${cond}${eased ? '2022년 12월에 완화된' : '기준일 당시'} 규제지역 LTV ${r.ltv}%`;
  }

  if (beforeJune) {
    r.cap = null; r.capTxt = ''; r.maxYears = null;
    if (c.holding === 'first') {
      // 생애최초 80%는 최대 6억원까지. 일반 LTV로 더 받을 수 있으면 일반 LTV로 본다
      const f = b.firstHomeOld;
      const plain = regulated ? b.regulatedLtvOld.ltv : (reg.ltv.noHome.other ?? 0);
      if (((c.value ?? c.price) * plain) / 100 > f.cap) { r.ltv = plain; r.why = `생애최초 ${f.ltv}%는 최대 ${manwon(f.cap)}이라, 더 많이 나오는 일반 LTV ${plain}%로 계산했습니다.`; }
      else { r.ltv = f.ltv; r.cap = f.cap; r.capName = '총액 한도'; r.capTxt = `생애최초 ${f.ltv}%는 최대 ${manwon(f.cap)}`; r.why = `${eased ? '2022년 8월에 완화된' : '기준일 당시'} 생애최초 LTV ${f.ltv}%`; }
    }
  } else if (c.basis <= b.flatCap.until && r.ltv !== null && r.ltv > 0) {
    r.cap = b.flatCap.cap; r.capName = '총액 한도';
    r.capTxt = `기준일 당시 수도권·규제지역 주택 구입 주담대는 최대 ${manwon(b.flatCap.cap)}`;
  }
  return r;
}
