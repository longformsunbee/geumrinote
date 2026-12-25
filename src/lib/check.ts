// 조건 입력 위저드 · 결과 화면 공통 로직 (GUIDE 10장). 화면과 분리해 테스트한다.
// 원칙: 개인 식별 정보는 묻지 않는다 · 결과는 쿼리스트링만으로 복원 · 근거 데이터가 없는 숫자는 만들지 않는다.
import policyJson from '../data/policy-loans.json';
import { schedule, pmt, limitRule, calcLimit, refinance, collateral, KB_LAND_URL, type Collateral, type Method, type Holding, type Zone, type Area, type Exemption, type Regulation, type LimitResult, type Rule } from './calc';
import { RATE_PLANS, ratePlan, planStress, dsrPct } from './dsr';
import { TIER_IDS, type TierId, type Product } from './data';
import { isDateStr, diffDays } from './timeline';
import { OTHER_TYPES, OTHER_DETAILS, ALL_DETAILS, hasDetail, REG_ASK } from './bizloan';
import { sggOptions, allSggOptions, SGG_UNK } from './sgg';

export type Purpose = 'buy' | 'refi' | 'living' | 'biz' | 'jeonse';
export type Answers = Record<string, string>;

export const PURPOSES: { id: Purpose; label: string; short: string; loan: string; product: 'mortgage' | 'jeonse' }[] = [
  { id: 'buy', label: '집을 사려고 해요 (잔금)', short: '잔금·구입', loan: 'loans/balance/', product: 'mortgage' },
  { id: 'refi', label: '금리를 낮추고 싶어요', short: '갈아타기', loan: 'loans/refinance/', product: 'mortgage' },
  { id: 'jeonse', label: '전세보증금이 필요해요', short: '전세', loan: 'loans/jeonse/', product: 'jeonse' },
  { id: 'biz', label: '사업자금이 필요해요 (부동산 담보)', short: '사업자금', loan: 'loans/business-apt/', product: 'mortgage' },
  { id: 'living', label: '생활자금이 필요해요 (주택 담보)', short: '생활자금', loan: 'loans/mortgage/', product: 'mortgage' },
];
export const purposeOf = (p: string) => PURPOSES.find((x) => x.id === p);

export const SIDO: { v: string; label: string; cap: boolean }[] = [
  { v: 'seoul', label: '서울', cap: true }, { v: 'gyeonggi', label: '경기', cap: true }, { v: 'incheon', label: '인천', cap: true },
  { v: 'busan', label: '부산', cap: false }, { v: 'daegu', label: '대구', cap: false }, { v: 'gwangju', label: '광주', cap: false },
  { v: 'daejeon', label: '대전', cap: false }, { v: 'ulsan', label: '울산', cap: false }, { v: 'sejong', label: '세종', cap: false },
  { v: 'gangwon', label: '강원', cap: false }, { v: 'chungbuk', label: '충북', cap: false }, { v: 'chungnam', label: '충남', cap: false },
  { v: 'jeonbuk', label: '전북', cap: false }, { v: 'jeonnam', label: '전남', cap: false }, { v: 'gyeongbuk', label: '경북', cap: false },
  { v: 'gyeongnam', label: '경남', cap: false }, { v: 'jeju', label: '제주', cap: false },
];
export const isCapital = (sido: string) => SIDO.find((s) => s.v === sido)?.cap ?? false;

/* ---------------- 규제지역(투기과열지구·조정대상지역) 자동 판정 ----------------
   국토교통부 지정 기준. 서울 25개 자치구 전역 + 경기 12곳(2025.10.16, 10·15 대책)
   + 경기 화성 동탄구·용인 기흥구·구리시(2026.7.1 신규 지정). 확인일 2026-12-09.
   바뀌면 이 목록만 고친다. */
export const ZONE_CHECKED = '2026-12-09';
export const GG_REG: { v: string; label: string }[] = [
  { v: 'gwacheon', label: '과천시' }, { v: 'gwangmyeong', label: '광명시' }, { v: 'hanam', label: '하남시' },
  { v: 'uiwang', label: '의왕시' }, { v: 'guri', label: '구리시' },
  { v: 'seongnam', label: '성남시 분당구·수정구·중원구' }, { v: 'suwon', label: '수원시 영통구·장안구·팔달구' },
  { v: 'anyang', label: '안양시 동안구' }, { v: 'yongin', label: '용인시 수지구·기흥구' }, { v: 'dongtan', label: '화성시 동탄구' },
];
/** 지역 답 → 규제지역 여부. 경기에서 시·구를 모르면 'unk'(두 경우 모두 계산), 아직 답이 없으면 undefined */
export function zoneOf(a: Answers): 'reg' | 'non' | 'unk' | undefined {
  if (!a.sido) return undefined;
  if (a.sido === 'seoul') return 'reg';
  if (a.sido === 'gyeonggi') return !a.gg ? undefined : a.gg === 'unk' ? 'unk' : a.gg === 'other' ? 'non' : 'reg';
  return SIDO.some((x) => x.v === a.sido) ? 'non' : undefined;
}
/** 결과·요약에 보일 지역 판정 문구 */
export function zoneText(a: Answers): string {
  const z = zoneOf(a);
  const sido = SIDO.find((x) => x.v === a.sido)?.label ?? '';
  if (z === 'reg') return `${a.sido === 'seoul' ? '서울 전역' : `경기 ${GG_REG.find((g) => g.v === a.gg)?.label ?? ''}`} · 규제지역(투기과열지구·조정대상지역)`;
  if (z === 'unk') return '경기 시·구를 몰라 규제지역·비규제 두 경우를 함께 계산';
  if (z === 'non') return isCapital(a.sido) ? `${sido}${a.sido === 'gyeonggi' ? ' (규제지역 외)' : ''} · 비규제 수도권` : `${sido} · 지방(비규제지역)`;
  return '';
}

/* ---------------- 질문 정의 (10-2) ---------------- */
export type Kind = 'choice' | 'money' | 'date' | 'rate' | 'int' | 'text' | 'apt' | 'aty';
export interface Option { v: string; label: string; desc?: string }
export interface Question {
  id: string;
  title: string;
  /** 목적·답에 따라 제목을 바꿀 때 */
  titleBy?: (a: Answers) => string;
  /** 답에 따라 바뀌는 기본값(없으면 def) */
  defBy?: (a: Answers) => number | undefined;
  label: string;           // 요약 화면 항목 이름
  labelBy?: (a: Answers) => string;
  help?: string;
  kind: Kind;
  options?: Option[];
  /** 앞의 답에 따라 보여 줄 보기만 고를 때 (검증은 options 전체로) */
  optionsBy?: (a: Answers) => Option[];
  /** 숫자 질문의 "모르면" 버튼: 누르면 이 값으로 저장 */
  alt?: { v: string; label: string };
  unit?: string;
  min?: number;
  max?: number;
  def?: number;
  /** 도움말 아래 외부 링크 (새 창) */
  link?: { href: string; label: string };
  /** 결과에 꼭 필요하지 않아 건너뛸 수 있는 질문 */
  optional?: boolean;
  when?: (a: Answers) => boolean;
  /** 앞의 답으로 화면이 알아서 채우는 질문 (값이 있으면 묻지 않고 넘어간다) */
  auto?: (a: Answers) => boolean;
  /** 답이 없어도 완료로 보는 조건 (예: 단지 선택 이전에 만든 결과 링크는 KB시세를 직접 넣었으니 단지가 없어도 된다) */
  skipIf?: (a: Answers) => boolean;
}

/** 아파트 단지를 목록에서 골랐는지 (2026-12-17: 고르면 단지·타입 시세를 자동 반영하고 KB시세·경기 시·구는 묻지 않는다) */
export const aptPicked = (a: Answers) => a.ht === 'apt' && !!a.cx && a.cx !== 'none';
/** 단지의 시·군·구('성남시 분당구', '과천시') → 경기 규제지역 보기 값. 목록에 없으면 'other' */
export function ggOfSgg(sgg: string): string {
  const hit = GG_REG.find((g) => {
    const [city, gus] = g.label.split(' ');
    return gus ? gus.split('·').some((gu) => sgg === `${city} ${gu}`) : sgg === city || sgg.startsWith(`${city} `);
  });
  return hit?.v ?? 'other';
}

/** 단지 고르기(2026-12-17) 이전에 만든 결과 링크: 갈아타기·사업자금은 주택 유형·지역 없이 가격만 있었다 */
const oldLink = (a: Answers) => a.ht === undefined && a.price !== undefined && (a.p === 'refi' || a.p === 'biz');
const P_DESC: Partial<Record<Purpose, string>> = { refi: '지금 대출을 다른 은행으로 옮기기' };
const YN: Option[] = [{ v: 'y', label: '예' }, { v: 'n', label: '아니오' }];
const MONEY_MAX = 50_000_000_000;

const Q: Record<string, Question> = {
  // 세입자 보증금 반환(tenant)은 아직 이 흐름에 없어 고르면 /tools/apt-limit/ 로 보낸다 (화면에서 처리)
  p: { id: 'p', title: '어떤 자금이 필요하세요?', label: '목적', kind: 'choice', options: [
    ...PURPOSES.map((p) => ({ v: p.id, label: p.label, desc: P_DESC[p.id] })),
    { v: 'tenant', label: '세입자 보증금을 돌려줘야 해요', desc: '지금 가진 아파트를 담보로' }] },
  ht: { id: 'ht', title: '어떤 주택인가요?', label: '주택 유형', kind: 'choice', skipIf: oldLink, options: [
    { v: 'apt', label: '아파트' }, { v: 'villa', label: '빌라·연립' }, { v: 'off', label: '오피스텔', desc: '주택이 아닌 담보로 보는 경우가 있어요' }, { v: 'house', label: '단독주택' }] },
  sido: { id: 'sido', title: '주택이 있는 지역은 어디인가요?', label: '지역', kind: 'choice', titleBy: (a) => (a.col === 'other' ? '부동산이 있는 지역은 어디인가요?' : '주택이 있는 지역은 어디인가요?'),
    options: SIDO.map((s) => ({ v: s.v, label: s.label })),
    help: '지역만 고르면 규제지역·비규제 수도권·지방을 자동으로 나눠 계산해요.', skipIf: (a) => a.p === 'refi' && oldLink(a) },
  cx: { id: 'cx', title: '아파트 단지를 골라 주세요', label: '단지', kind: 'apt', when: (a) => a.ht === 'apt',
    help: '단지 이름이나 동 이름으로 찾아 주세요. 단지와 타입을 고르면 시세를 따로 찾지 않아도 자동으로 반영해요.',
    alt: { v: 'none', label: '찾는 단지가 없어요 (직접 입력)' }, skipIf: (a) => a.cx === undefined && (a.kb !== undefined || (a.p !== 'buy' && a.price !== undefined)) },
  ty: { id: 'ty', title: '어떤 타입인가요?', label: '타입', kind: 'aty', when: aptPicked },
  cxn: { id: 'cxn', title: '단지 이름', label: '단지 이름', kind: 'text', max: 60, when: aptPicked, auto: () => true },
  gg: { id: 'gg', title: '경기도 어느 시·구인가요?', label: '경기 시·구', kind: 'choice', when: (a) => a.sido === 'gyeonggi', auto: aptPicked,
    help: '규제지역(투기과열지구·조정대상지역)인지 지역으로 자동 판단해요.',
    options: [...GG_REG.map((g) => ({ v: g.v, label: g.label, desc: '규제지역' })),
      { v: 'other', label: '그 밖의 경기 지역', desc: '비규제 수도권' }, { v: 'unk', label: '잘 모르겠어요', desc: '두 경우를 함께 보여 드려요' }] },
  // 매매(잔금)는 '매입가격'. 그 밖의 목적은 단지를 고르면 시세를 자동으로 넣고 묻지 않는다 (2026-12-17 대표님)
  price: { id: 'price', title: '주택 가격은 얼마인가요?', label: '주택 가격', kind: 'money', unit: '원', max: MONEY_MAX, def: 600_000_000,
    titleBy: (a) => (a.p === 'buy' ? '매입가격은 얼마인가요?' : '주택 가격은 얼마인가요?'),
    labelBy: (a) => (a.p === 'buy' ? '매입가격' : '주택 가격'),
    help: '사려는 집은 매매가·분양가, 가지고 있는 집은 지금 시세를 넣어 주세요.', auto: (a) => aptPicked(a) && a.p !== 'buy' },
  kb: { id: 'kb', title: 'KB시세(일반평균가)는 얼마인가요?', label: 'KB시세', kind: 'money', unit: '원', max: MONEY_MAX,
    help: '은행은 매매가와 KB시세 중 낮은 값으로 한도를 계산합니다. KB부동산에서 단지와 면적을 고르면 일반평균가를 볼 수 있어요.',
    link: { href: KB_LAND_URL, label: 'KB부동산에서 시세 확인' }, alt: { v: 'unk', label: '잘 모르겠어요 (주택 가격으로 계산)' }, auto: aptPicked },
  date: { id: 'date', title: '잔금일은 언제인가요?', label: '잔금일', kind: 'date', alt: { v: 'none', label: '아직 몰라요' }, optional: true },
  hold: { id: 'hold', title: '지금 집을 가지고 있나요?', label: '주택 보유', kind: 'choice', options: [
    { v: 'none', label: '무주택' }, { v: 'cond', label: '1주택 (처분 예정)', desc: '새 집을 사고 기존 집을 팔 계획' },
    { v: 'one', label: '1주택 (계속 보유)' }, { v: 'multi', label: '2주택 이상' }] },
  first: { id: 'first', title: '생애 처음으로 집을 사는 건가요?', label: '생애최초', kind: 'choice', options: YN, when: (a) => a.hold === 'none' },
  job: { id: 'job', title: '어떤 일을 하세요?', label: '직업 유형', kind: 'choice', help: '소득 확인 방법 안내에만 씁니다.', options: [
    { v: 'emp', label: '직장인' }, { v: 'self', label: '개인사업자' }, { v: 'ceo', label: '법인 대표' }, { v: 'free', label: '프리랜서' }, { v: 'etc', label: '기타' }] },
  inc: { id: 'inc', title: '세전 연소득은 얼마인가요?', label: '연소득', kind: 'money', unit: '원', max: 10_000_000_000, def: 70_000_000 },
  joint: { id: 'joint', title: '방금 넣은 소득은 부부합산인가요?', label: '부부합산', kind: 'choice', help: '정책대출은 부부합산 소득으로 판단합니다.',
    options: [{ v: 'y', label: '예, 부부합산이에요' }, { v: 'n', label: '아니요, 본인 소득이에요' }] },
  debt: { id: 'debt', title: '기존 대출의 1년 치 원금+이자는 얼마인가요?', label: '기존 대출 연 원리금', kind: 'money', unit: '원', max: 10_000_000_000, def: 0,
    help: '신용대출·자동차 할부 등 지금 갚고 있는 대출의 합계입니다. 대략 넣어도 됩니다.', alt: { v: '0', label: '대출 없음' } },
  // 금리 유형: 스트레스 금리를 몇 % 더하는지 정한다. 이 질문이 없던 때 만든 링크는 변동형으로 계산한다 (2026-12-24)
  rt: { id: 'rt', title: '새 대출은 어떤 금리로 받을 생각인가요?', label: '금리 유형', kind: 'choice', skipIf: (a) => a.rt === undefined,
    help: '소득 기준(DSR) 한도를 계산할 때 더하는 스트레스 금리가 금리 유형마다 달라요.', options: RATE_PLANS.map((p) => ({ v: p.v, label: p.label, desc: p.desc })) },
  need: { id: 'need', title: '필요한 대출금은 얼마인가요?', label: '필요한 대출금', kind: 'money', unit: '원', max: MONEY_MAX, def: 300_000_000,
    alt: { v: 'max', label: '잘 모르겠어요 (최대 한도 보기)' } },
  amt: { id: 'amt', title: '필요한 대출금은 얼마인가요?', label: '필요한 대출금', kind: 'money', unit: '원', max: MONEY_MAX, def: 100_000_000,
    titleBy: (a) => (a.p === 'biz' ? '필요한 대출금은 얼마인가요? (기존 대출금 제외, 순수 필요 금액만)' : '필요한 대출금은 얼마인가요?') },
  yrs: { id: 'yrs', title: '몇 년 동안 갚을 계획인가요?', label: '대출 기간', kind: 'choice', options: [
    { v: '10', label: '10년' }, { v: '20', label: '20년' }, { v: '30', label: '30년', desc: '가장 많이 고르는 기간' }, { v: '40', label: '40년' }] },
  m: { id: 'm', title: '어떻게 갚을 계획인가요?', label: '상환 방식', kind: 'choice', options: [
    { v: 'eq', label: '원리금균등', desc: '매달 같은 금액' }, { v: 'pr', label: '원금균등', desc: '처음에 많이, 점점 줄어듦' }] },
  pol: { id: 'pol', title: '정책대출(디딤돌·보금자리론 등)도 확인할까요?', label: '정책대출 확인', kind: 'choice', options: YN },
  mar: { id: 'mar', title: '혼인한 지 7년 이내인가요?', label: '혼인 7년 이내', kind: 'choice', options: YN },
  birth: { id: 'birth', title: '최근 2년 안에 출산(입양)했나요?', label: '2년 내 출산', kind: 'choice', options: YN },
  kids: { id: 'kids', title: '미성년 자녀는 몇 명인가요?', label: '자녀 수', kind: 'choice', options: [
    { v: '0', label: '없음' }, { v: '1', label: '1명' }, { v: '2', label: '2명' }, { v: '3', label: '3명 이상' }] },
  // 갈아타기
  own: { id: 'own', title: '이 집을 포함해 집이 몇 채인가요?', label: '보유 주택 수', kind: 'choice', help: '부부 합산 기준이에요. 규제지역에 2채 이상이면 담보인정비율이 달라져요.',
    options: [{ v: 'one', label: '이 집 1채' }, { v: 'multi', label: '2채 이상' }],
    // 한도 계산 이전에 만든 결과 링크는 이 답 없이도 열린다
    skipIf: (a) => a.own === undefined && ((a.p === 'refi' && a.ht === undefined) || (a.p === 'living' && a.amt !== undefined)) },
  odebt: { id: 'odebt', title: '갈아탈 대출을 뺀 다른 대출의 1년 치 원금+이자는 얼마인가요?', label: '다른 대출 연 원리금', kind: 'money', unit: '원', max: 10_000_000_000, def: 0,
    help: '신용대출·자동차 할부 등 다른 대출이 있으면 넣어 주세요. 소득 기준(DSR) 한도를 계산할 때 씁니다.', alt: { v: '0', label: '다른 대출 없음' },
    skipIf: (a) => a.odebt === undefined && a.ht === undefined },
  bal: { id: 'bal', title: '지금 대출의 남은 원금은 얼마인가요?', label: '남은 원금', kind: 'money', unit: '원', max: MONEY_MAX, def: 250_000_000 },
  rate: { id: 'rate', title: '지금 대출 금리는 몇 %인가요?', label: '지금 금리', kind: 'rate', unit: '%', max: 30, def: 5.6 },
  rem: { id: 'rem', title: '남은 기간은 몇 년인가요?', label: '남은 기간', kind: 'int', unit: '년', min: 1, max: 50, def: 25,
    titleBy: (a) => (a.rm === 'bl' ? '만기까지 남은 기간은 몇 년인가요?' : '남은 기간은 몇 년인가요?'),
    defBy: (a) => (a.rm === 'bl' ? 3 : undefined) },
  rm: { id: 'rm', title: '지금 대출은 어떻게 갚고 있나요?', label: '상환 방식', kind: 'choice', options: [
    { v: 'eq', label: '원리금균등', desc: '매달 같은 금액(원금+이자)' }, { v: 'pr', label: '원금균등', desc: '원금을 똑같이 나눠 갚아 점점 줄어듦' },
    { v: 'bl', label: '만기일시상환', desc: '매달 이자만 내고 원금은 만기에 한 번에' }] },
  ld: { id: 'ld', title: '대출받은 날은 언제인가요?', label: '대출받은 날', kind: 'date', help: '중도상환수수료가 남았는지 계산하는 데 씁니다.' },
  fee: { id: 'fee', title: '중도상환수수료율은 몇 %인가요?', label: '중도상환수수료율', kind: 'rate', unit: '%', max: 5, def: 1.2,
    help: '대출 약정서나 은행 앱에서 확인할 수 있어요.', alt: { v: 'unk', label: '잘 모르겠어요' } },
  ex: { id: 'ex', title: '중도상환수수료 면제 조건이 있나요?', label: '수수료 면제', kind: 'choice', options: [
    { v: 'none', label: '없음' }, { v: 'annual10', label: '매년 원금 10%까지 면제' }, { v: 'half', label: '수수료 50% 감면' }, { v: 'unk', label: '잘 모르겠어요' }] },
  // 생활자금 · 사업자금
  mbal: { id: 'mbal', title: '이 집에 있는 기존 담보대출 잔액(합계)은 얼마인가요?', label: '기존 담보대출', kind: 'money', titleBy: (a) => (a.col === 'other' ? '이 부동산에 있는 기존 담보대출 잔액(합계)은 얼마인가요?' : '이 집에 있는 기존 담보대출 잔액(합계)은 얼마인가요?'), unit: '원', max: MONEY_MAX, def: 0, alt: { v: '0', label: '없음' } },
  biz: { id: 'biz', title: '사업자 유형은 무엇인가요?', label: '사업자 유형', kind: 'choice', options: [{ v: 'ind', label: '개인사업자' }, { v: 'corp', label: '법인' }] },
  age: { id: 'age', title: '사업한 지 얼마나 됐나요?', label: '업력', kind: 'choice', options: [
    { v: 'lt1', label: '1년 미만' }, { v: '1to3', label: '1~3년' }, { v: 'gt3', label: '3년 이상' }] },
  // 사업자금: 방 1개 최우선변제금 지역 구분 (경기·인천만 시도로 정해지지 않아 따로 묻는다)
  // 단지를 고르면 단지 주소로 정한다(bizloan.ts pzOfAddr). 주소로 못 정하는 곳만 묻는다 (2026-12-17)
  pzg: { id: 'pzg', title: '경기도 어느 지역인가요?', label: '세부 지역', kind: 'choice', when: (a) => a.sido === 'gyeonggi', auto: aptPicked,
    help: '한도에서 빼는 소액임차보증금(최우선변제금)이 지역마다 달라요.',
    options: [{ v: 'dense', label: '수원·성남·고양·부천·안양·의정부 등 과밀억제권역, 용인·화성·김포' },
      { v: 'metro', label: '안산·광주·파주·이천·평택' }, { v: 'other', label: '그 밖의 경기 지역' }, { v: 'unk', label: '잘 모르겠어요', desc: '공제액이 큰 쪽으로 계산해요' }] },
  pzi: { id: 'pzi', title: '인천 어느 지역인가요?', label: '세부 지역', kind: 'choice', when: (a) => a.sido === 'incheon', auto: aptPicked,
    help: '한도에서 빼는 소액임차보증금(최우선변제금)이 지역마다 달라요.',
    options: [{ v: 'dense', label: '인천 대부분 (과밀억제권역)' },
      { v: 'metro', label: '인천경제자유구역 등 과밀억제권역이 아닌 곳' }, { v: 'other', label: '강화군·옹진군' }, { v: 'unk', label: '잘 모르겠어요', desc: '공제액이 큰 쪽으로 계산해요' }] },
  // 사업자금: 기존 대출이 있으면 대환(선순위)인지 유지(후순위)인지 묻는다
  rank: { id: 'rank', title: '기존 담보대출은 어떻게 하실 건가요?', label: '기존 대출 처리', kind: 'choice', when: (a) => Number(a.mbal) > 0,
    options: [{ v: 'senior', label: '기존 대출을 갚고(대환) 선순위로 받을래요', desc: '새 대출로 기존 대출을 정리' },
      { v: 'sub', label: '기존 대출은 그대로 두고 후순위로 받을래요', desc: '기존 대출 뒤에 추가로 받기' }] },
  ln: { id: 'ln', title: '기존 담보대출은 몇 건인가요?', label: '기존 대출 건수', kind: 'choice', when: (a) => a.rank === 'sub',
    options: [{ v: '1', label: '1건' }, { v: '2', label: '2건' }, { v: '3', label: '3건' }] },
  ...Object.fromEntries([1, 2, 3].flatMap((i) => {
    const nth = i === 1 ? '첫 번째' : i === 2 ? '두 번째' : '세 번째';
    const cm: Question = { id: `cm${i}`, title: `${nth} 대출의 채권최고액은 얼마인가요?`, label: `대출 ${i} 채권최고액`, kind: 'money', unit: '원', max: MONEY_MAX,
      help: '등기부등본 을구의 "채권최고액"입니다. 모르면 아래 버튼을 누르세요. 대출 잔액의 120%로 자동 계산해요.',
      alt: { v: 'unk', label: '잘 모르겠어요 (잔액의 120%로 계산)' }, when: (a) => a.rank === 'sub' && Number(a.ln) >= i };
    const lb: Question = { id: `lb${i}`, title: `${nth} 대출의 남은 잔액은 얼마인가요?`, label: `대출 ${i} 잔액`, kind: 'money', unit: '원', max: MONEY_MAX,
      help: '이 금액의 120%를 채권최고액으로 보고 계산해요.', when: (a) => a.rank === 'sub' && Number(a.ln) >= i && Number(a.ln) > 1 && a[`cm${i}`] === 'unk' };
    return [[`cm${i}`, cm], [`lb${i}`, lb]];
  })),
  ten: { id: 'ten', title: '이 집에 세입자가 있나요?', label: '세입자', kind: 'choice', when: (a) => a.rank === 'sub', options: YN },
  tdep: { id: 'tdep', title: '세입자 보증금은 얼마인가요?', label: '세입자 보증금', kind: 'money', unit: '원', max: MONEY_MAX, when: (a) => a.rank === 'sub' && a.ten === 'y' },
  use: { id: 'use', title: '자금은 어디에 쓰실 건가요?', label: '자금 용도', kind: 'choice', options: [
    { v: 'op', label: '운전자금', desc: '인건비·재료비 등 운영비' }, { v: 'fac', label: '시설자금', desc: '설비·인테리어 등' }] },
  // 사업자금: 담보 부동산 (2026-12-09 운영자 요청) — 아파트·주택은 기존 흐름, 그 밖의 부동산은 감정가 기준 흐름
  col: { id: 'col', title: '어떤 부동산을 담보로 하실 건가요?', label: '담보 부동산', kind: 'choice', options: [
    { v: 'house', label: '아파트·주택', desc: '아파트·빌라·단독주택' },
    { v: 'other', label: '그 밖의 부동산', desc: '오피스텔·상가·토지·공장·창고·숙박시설·지식산업센터 등' }] },
  ct: { id: 'ct', title: '어떤 부동산인가요?', label: '부동산 종류', kind: 'choice', options: OTHER_TYPES.map((t) => ({ v: t.v, label: t.label, desc: t.desc })) },
  cd: { id: 'cd', title: '조금 더 자세히 골라 주세요', label: '세부 품목', kind: 'choice', when: (a) => hasDetail(a.ct),
    help: '같은 종류라도 세부 품목과 지역에 따라 금융사가 적용하는 담보인정비율이 달라요.',
    options: ALL_DETAILS, optionsBy: (a) => OTHER_DETAILS[a.ct] ?? [] },
  cte: { id: 'cte', title: '어떤 부동산인지 적어 주세요', label: '기타 부동산', kind: 'text', max: 40, when: (a) => a.ct === 'etc',
    help: '예: 펜션, 캠핑장, 체육시설' },
  reg: { id: 'reg', title: '등기가 어떻게 되어 있나요?', label: '등기 형태', kind: 'choice', when: (a) => REG_ASK.includes(a.ct),
    help: '호실별로 등기된 집합건물은 한도에서 상가 소액임차인 최우선변제금 1개를 빼고 계산해요.',
    options: [{ v: 'unit', label: '호실별(구분) 등기', desc: '집합상가·아파트형공장·생활형숙박시설·오피스 등' },
      { v: 'whole', label: '토지·건물 따로 등기', desc: '통상가·통건물·단독 공장·일반 숙박시설' },
      { v: 'unk', label: '잘 모르겠어요', desc: '최우선변제금을 빼고 계산해요' }] },
  czg: { id: 'czg', title: '경기도 어느 지역인가요?', label: '세부 지역', kind: 'choice', when: (a) => a.sido === 'gyeonggi',
    help: '한도에서 빼는 상가 소액임차인 최우선변제금이 지역마다 달라요.',
    options: [{ v: 'dense', label: '수원·성남·고양·부천·안양·의정부·구리·하남·광명·과천·의왕·군포·시흥 등 과밀억제권역' },
      { v: 'metro', label: '안산·용인·김포·광주' }, { v: 'other', label: '그 밖의 경기 지역', desc: '화성·평택·파주·이천 등' },
      { v: 'unk', label: '잘 모르겠어요', desc: '공제액이 큰 쪽으로 계산해요' }] },
  sgg: { id: 'sgg', title: '어느 시·군·구인가요?', label: '시·군·구', kind: 'choice', when: (a) => !!a.sido,
    help: '금융사는 같은 부동산이라도 시·군·구마다 담보비율을 다르게 정해요.',
    options: [...allSggOptions(), { v: SGG_UNK, label: '목록에 없거나 잘 모르겠어요', desc: '낮은 쪽 기준으로 계산해요' }],
    optionsBy: (a) => [...sggOptions(a.sido), { v: SGG_UNK, label: '목록에 없거나 잘 모르겠어요', desc: '낮은 쪽 기준으로 계산해요' }] },
  addr: { id: 'addr', title: '부동산 소재지는 어디인가요?', label: '소재지', kind: 'text', max: 60,
    help: '동(읍·면)까지만 적어 주세요. 예: 수원시 영통구 매탄동. 번지·호수는 적지 않아도 돼요.' },
  mv: { id: 'mv', title: '대략적인 현재 시세는 얼마인가요?', label: '현재 시세', kind: 'money', unit: '원', max: MONEY_MAX, def: 500_000_000,
    help: '주변 매물·실거래가 기준으로 대략적인 금액이면 돼요.' },
  ap: { id: 'ap', title: '최근 3개월 안에 받은 감정가가 있나요?', label: '감정가 (3개월 이내)', kind: 'money', unit: '원', max: MONEY_MAX,
    help: '금융사는 감정가를 기준으로 한도를 정해요. 감정가가 없으면 시세의 90%로 추정해 계산해요.',
    alt: { v: 'none', label: '감정받은 적 없어요 (시세로 추정)' } },
  // 전세
  dep: { id: 'dep', title: '전세보증금은 얼마인가요?', label: '전세보증금', kind: 'money', unit: '원', max: MONEY_MAX, def: 300_000_000 },
  nh: { id: 'nh', title: '세대원 모두 무주택인가요?', label: '무주택', kind: 'choice', options: YN },
};
export const QUESTIONS = Q;

const isPolicyOn = (a: Answers) => a.pol === 'y';
const isHouse = (a: Answers) => a.col === 'house';
const isOther = (a: Answers) => a.col === 'other';
const FLOW: Record<Purpose, (string | [string, (a: Answers) => boolean])[]> = {
  buy: ['ht', 'sido', 'cx', 'ty', 'cxn', 'gg', 'price', 'kb', 'date', 'hold', 'first', 'job', 'inc', 'joint', 'debt', 'rt', 'need', 'yrs', 'm', 'pol',
    ['mar', isPolicyOn], ['birth', isPolicyOn], ['kids', isPolicyOn]],
  refi: ['ht', 'sido', 'cx', 'ty', 'cxn', 'gg', 'bal', 'rate', 'rm', 'rem', 'ld', 'fee', 'ex', 'price', 'own', 'inc', 'odebt', 'rt'],
  living: ['ht', 'sido', 'cx', 'ty', 'cxn', 'gg', 'price', 'mbal', 'own', 'inc', 'debt', 'rt', 'amt'],
  // 담보가 아파트·주택이면 기존 흐름, 그 밖의 부동산이면 종류·등기·소재지·시세·감정가를 묻는다
  biz: ['biz', 'age', 'col', ['ht', isHouse], ['ct', isOther], ['cd', isOther], ['cte', isOther], ['reg', isOther], 'sido', ['cx', isHouse], ['ty', isHouse], ['cxn', isHouse], ['sgg', isOther], ['gg', isHouse], ['pzg', isHouse], ['czg', isOther], 'pzi',
    ['addr', isOther], ['price', isHouse], ['mv', isOther], ['ap', isOther], 'mbal', 'rank', 'ln', 'cm1', 'lb1', 'cm2', 'lb2', 'cm3', 'lb3',
    ['ten', isHouse], ['tdep', isHouse], 'amt', 'use'],
  jeonse: ['dep', 'sido', 'nh', 'inc', 'joint', 'amt', 'mar', 'birth', 'kids'],
};

/** 목적 + 지금까지의 답 → 물어볼 질문 순서 (목적 질문 포함) */
export function flow(a: Answers): Question[] {
  const p = purposeOf(a.p ?? '');
  if (!p) return [Q.p];
  const list = FLOW[p.id].filter((x) => (Array.isArray(x) ? x[1](a) : true)).map((x) => Q[Array.isArray(x) ? x[0] : x]);
  return [Q.p, ...list.filter((q) => !q.when || q.when(a))];
}

/** 앞의 답에 따라 보기가 좁혀지는 질문이면 그 보기 안의 값인지 (예: 종류를 바꾼 뒤 남은 세부 품목) */
const fitsAnswers = (q: Question, a: Answers, v: string) => !q.optionsBy || q.optionsBy(a).some((o) => o.v === v);

/** 값 하나가 질문 형식에 맞는지 */
export function validValue(q: Question, v: string | undefined | null): boolean {
  if (v === undefined || v === null || v === '') return false;
  if (q.alt && v === q.alt.v) return true;
  switch (q.kind) {
    case 'choice': return !!q.options?.some((o) => o.v === v);
    case 'date': return isDateStr(v);
    case 'money': case 'int': {
      if (!/^\d+$/.test(v)) return false;
      const n = Number(v);
      return n >= (q.min ?? 0) && n <= (q.max ?? Infinity);
    }
    case 'apt': return /^[0-9a-f]{6,32}$/.test(v);
    case 'aty': return v.length <= 30 && /^[0-9A-Za-z가-힣㎡.\- ]+$/.test(v);
    case 'text': {
      const t = v.trim();
      return t.length >= 2 && t.length <= (q.max ?? 60) && !/[<>{}\\]/.test(t);
    }
    case 'rate': {
      if (!/^\d+(\.\d+)?$/.test(v)) return false;
      const n = Number(v);
      return n >= (q.min ?? 0) && n <= (q.max ?? Infinity);
    }
  }
}

/** 쿼리스트링(또는 저장값) → 검증된 답. 흐름에 없는 키와 잘못된 값은 버린다. */
export function parseAnswers(src: URLSearchParams | Answers): Answers {
  const get = (k: string) => (src instanceof URLSearchParams ? src.get(k) : src[k]);
  const out: Answers = {};
  // 흐름은 앞 질문의 답에 따라 바뀌므로, 순서대로 읽으며 다시 계산한다
  for (let guard = 0; guard < 40; guard++) {
    const qs = flow(out);
    let added = false;
    for (const q of qs) {
      if (q.id in out) continue;
      const v = get(q.id);
      if (validValue(q, v) && fitsAnswers(q, out, v!)) { out[q.id] = v!; added = true; }
    }
    if (!added) break;
  }
  // 흐름에서 빠진 답 정리 (예: 정책대출 '아니오'로 바꾼 뒤 남은 혼인·출산 답)
  const ids = new Set(flow(out).map((q) => q.id));
  for (const k of Object.keys(out)) if (!ids.has(k)) delete out[k];
  // 규제지역은 묻지 않고 지역 답으로 정한다 (쿼리에는 싣지 않고 매번 다시 계산)
  const z = zoneOf(out);
  if (z && ids.has('sido') && out.p !== 'jeonse' && !(out.p === 'biz' && out.col === 'other')) out.zone = z;
  return out;
}

export const missing = (a: Answers) => flow(a).filter((q) => !q.skipIf?.(a) && (!validValue(q, a[q.id]) || !fitsAnswers(q, a, a[q.id])));
export const isComplete = (a: Answers) => !!purposeOf(a.p ?? '') && missing(a).length === 0;

/** 단지를 고르면 자동으로 채운 시세가 들어가는 답(매매=kb, 그 밖=price). 주소에는 넣지 않는다 (2026-12-17) */
export const autoPriceKey = (a: Answers): 'kb' | 'price' | null => (aptPicked(a) ? (a.p === 'buy' ? 'kb' : 'price') : null);
export function toQuery(a: Answers): string {
  const q = new URLSearchParams();
  const skip = autoPriceKey(a);
  for (const qq of flow(a)) if (a[qq.id] !== undefined && qq.id !== skip) q.set(qq.id, a[qq.id]);
  return q.toString();
}

/** 요약 화면에 보일 답 */
export function displayValue(q: Question, v: string | undefined): string {
  if (v === undefined) return '미입력';
  if (q.alt && v === q.alt.v) return q.alt.label;
  if (q.kind === 'choice') return q.options?.find((o) => o.v === v)?.label ?? v;
  if (q.kind === 'money') return `${Number(v).toLocaleString('ko-KR')}원`;
  if (q.kind === 'rate') return `${v}%`;
  if (q.kind === 'int') return `${v}${q.unit ?? ''}`;
  if (q.kind === 'text' || q.kind === 'aty' || q.kind === 'apt') return v;
  return v.replaceAll('-', '.');
}

/* ---------------- 공시 금리 (결과 탭 ①) ---------------- */
export interface RateRow { bank: string; rate: number | null }
export function rateRows(p: Product, tier: TierId): RateRow[] {
  return p.banks
    .map((b) => ({ bank: b.name, rate: b.rates[tier] }))
    .sort((x, y) => (x.rate === null ? 1 : y.rate === null ? -1 : x.rate - y.rate || x.bank.localeCompare(y.bank, 'ko')));
}
/** 은행 평균금리(avg)의 범위·평균 */
export function avgStats(p: Product): { low: number; mean: number; high: number; n: number } | null {
  const v = p.banks.map((b) => b.rates.avg).filter((x): x is number => x !== null);
  if (!v.length) return null;
  const mean = Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 100) / 100;
  return { low: Math.min(...v), mean, high: Math.max(...v), n: v.length };
}
export const isTier = (t: string): t is TierId => (TIER_IDS as readonly string[]).includes(t);

/** 월 상환액(첫 달). 전세는 만기일시(이자만) */
export function monthly(amount: number, ratePct: number, years: number, method: Method): number {
  return schedule(amount, ratePct, Math.round(years * 12), method).first;
}

/* ---------------- 한도 (잔금·구입만) ---------------- */
export function holdingOf(a: Answers): Holding {
  if (a.hold === 'none') return a.first === 'y' ? 'first' : 'none';
  if (a.hold === 'cond') return 'cond';
  if (a.hold === 'one') return 'one';
  return 'multi';
}
export interface LimitCase { zone: Zone; rule: Rule; result: LimitResult; col: Collateral }
/** 필요한 금액을 빌렸을 때의 스트레스 DSR(%). 금액을 정하지 않았으면 null */
export const wantDsr = (a: Answers, want: number, ratePct: number, stress: number, years: number): number | null =>
  want > 0 ? dsrPct(Number(a.inc), Number(a.p === 'refi' ? a.odebt : a.debt) || 0, want, ratePct + stress, Math.round(years * 12)) : null;
/** 규제지역을 모르면 두 경우를 모두 계산한다 */
export function buyLimits(reg: Regulation, a: Answers, ratePct: number, today: string): LimitCase[] {
  const zones: Zone[] = a.zone === 'reg' ? ['reg'] : a.zone === 'non' ? ['non'] : ['reg', 'non'];
  const area: Area = isCapital(a.sido) ? 'cap' : 'loc';
  // 담보 가치 = 주택 가격과 KB시세 중 낮은 값 (KB시세를 모르면 주택 가격)
  const col = collateral(Number(a.price), a.kb && a.kb !== 'unk' ? Number(a.kb) : null);
  return zones.map((zone) => {
    const rule = limitRule(reg, { zone, area, holding: holdingOf(a), sector: 'bank', price: col.market, value: col.value }, today);
    const yrs = rule.maxYears ? Math.min(Number(a.yrs), rule.maxYears) : Number(a.yrs);
    const stress = planStress(rule.stress, reg.stressShare, rule.strict, ratePlan(a.rt), yrs);
    const result = calcLimit(rule, { price: col.value, income: Number(a.inc), existingAnnual: Number(a.debt), ratePct, years: Number(a.yrs), stress });
    return { zone, rule, result, col };
  });
}

/* ---------------- 한도 (갈아타기·생활자금: 가지고 있는 집을 담보로) ----------------
   2026-12-17 대표님: 대환·생활자금도 규제 기준 최종 한도를 보여준다. /tools/apt-limit/ 와 같은 기준.
   - LTV: 지역 기준(규제지역 / 그 밖), 규제지역 2주택 이상은 확인 중
   - 생활자금: 생활안정자금 성격 → 주택가격별 한도 미적용(금융위 2025.10.15 FAQ 3-1), 기존 담보대출 잔액을 뺀다
   - 갈아타기: 새 대출이라 가계대출 규제 모두 적용(주택가격별 한도 포함, 대표님 확인 2026-12-14)
   - DSR: 은행 한도, 스트레스 금리 가산, 30년 원리금균등 가정 */
export interface OwnCase { zone: Zone; ok: boolean; ltv: number | null; byLtv: number; byDsr: number; cap: number | null; capTxt: string;
  limit: number; binding: 'LTV' | 'DSR' | '주택가격별 한도'; stress: number | null; dsr: number | null; years: number; mbal: number }
export const OWN_YEARS = 30;
export function ownLimits(reg: Regulation, a: Answers, ratePct: number, today: string): OwnCase[] | null {
  if ((a.p !== 'refi' && a.p !== 'living') || !a.own || !a.price || !a.inc) return null;
  const zones: Zone[] = a.zone === 'reg' ? ['reg'] : a.zone === 'non' ? ['non'] : ['reg', 'non'];
  const area: Area = isCapital(a.sido) ? 'cap' : 'loc';
  const price = Number(a.price), years = OWN_YEARS;
  const mbal = a.p === 'living' ? Number(a.mbal) || 0 : 0;
  const debt = Number(a.p === 'refi' ? a.odebt : a.debt) || 0;
  return zones.map((zone) => {
    const rule = limitRule(reg, { zone, area, holding: 'none', sector: 'bank', price }, today);
    const ltv = a.own === 'multi' && zone === 'reg' ? null : zone === 'reg' ? reg.ltv.noHome.regulated : reg.ltv.noHome.other;
    const cap = a.p === 'refi' ? rule.cap : null;
    const stress = planStress(rule.stress, reg.stressShare, rule.strict, ratePlan(a.rt), years);
    const base = { zone, ltv, cap, capTxt: a.p === 'refi' ? rule.capTxt : '', stress, dsr: rule.dsr, years, mbal };
    if (ltv === null || stress === null || rule.dsr === null) return { ...base, ok: false, byLtv: 0, byDsr: 0, limit: 0, binding: 'LTV' as const };
    const byLtv = Math.max(0, (price * ltv) / 100 - mbal);
    const room = (Number(a.inc) * rule.dsr) / 100 - debt;
    const byDsr = room > 0 ? room / (pmt(1, ratePct + stress, years * 12) * 12) : 0;
    const limit = Math.max(0, Math.min(byLtv, byDsr, cap ?? Infinity));
    const binding = cap !== null && cap <= byLtv && cap <= byDsr ? '주택가격별 한도' as const : byLtv <= byDsr ? 'LTV' as const : 'DSR' as const;
    return { ...base, ok: true, byLtv, byDsr, limit, binding };
  });
}

/* ---------------- 한도 (전세) ----------------
   2026-12-17 대표님: 전세자금대출은 보증금의 최대 80%까지로 계산해 보여준다. */
export const JEONSE_RATIO = 80;
export const jeonseLimit = (a: Answers) => (a.p === 'jeonse' && a.dep ? Math.floor((Number(a.dep) * JEONSE_RATIO) / 100) : null);

/* ---------------- 갈아타기 ---------------- */
export const DEFAULT_FEE = 1.2;          // 수수료율을 모를 때 쓰는 예시값(경고와 함께 표시)
export const FEE_PERIOD = 36;            // 보통 3년
/** 대출받은 날 → 지난 개월 수(오늘 기준, 내림) */
export function elapsedMonths(loanDate: string, today: string): number {
  const [y1, m1, d1] = loanDate.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  let m = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) m -= 1;
  return Math.max(0, m);
}
export function refiFor(a: Answers, newRatePct: number, today: string) {
  return refinance({
    balance: Number(a.bal), oldRatePct: Number(a.rate), newRatePct, months: Number(a.rem) * 12,
    feeRatePct: a.fee === 'unk' ? DEFAULT_FEE : Number(a.fee),
    elapsedMonths: elapsedMonths(a.ld, today), periodMonths: FEE_PERIOD, otherCosts: 0,
    method: (a.rm as Method) ?? 'eq', exemption: (a.ex === 'unk' ? 'none' : a.ex) as Exemption,
  });
}

/* ---------------- 정책대출 판정 (9-6, 10-3 탭 ③) ---------------- */
interface Elig {
  purpose: 'buy' | 'jeonse';
  noHome: boolean | null;
  birth?: boolean;
  income: { base: number | null; first?: number; kids2?: number; newlywed?: number; dual?: number } | null;
  price: { base: number; kids2?: number; newlywed?: number } | null;
  deposit: { cap: number; loc: number } | null;
  notes: string[];
}
export type Verdict = 'yes' | 'check' | 'no';
export interface Reason { state: 'ok' | 'fail' | 'unknown'; text: string }
export interface PolicyVerdict { id: string; name: string; org: string; url: string; linkText: string; rates: string; verdict: Verdict; reasons: Reason[]; notes: string[] }

/** 판정에 쓰는 조건 (위저드 답 또는 정책대출 페이지 간이 체크에서 만든다) */
export interface PolicyCond {
  purpose: 'buy' | 'jeonse';
  noHome: boolean | null;       // null = 모름(예: 처분 예정 1주택)
  income: number | null;
  joint: boolean | null;
  price: number | null;         // 구입: 주택 가격
  deposit: number | null;       // 전세: 보증금
  capital: boolean;
  first: boolean;
  married7: boolean | null;
  birth2y: boolean | null;
  kids: number | null;
}
const eok = (v: number) => {
  const m = Math.round(v / 10_000);
  return m >= 10_000 ? `${m / 10_000}억원` : `${(m / 1000).toLocaleString('ko-KR')}천만원`;
};

export function judgePolicy(c: PolicyCond): PolicyVerdict[] {
  const out: PolicyVerdict[] = [];
  for (const item of policyJson.items) {
    for (const e of (item.eligibility as Elig[]).filter((x) => x.purpose === c.purpose)) {
      const R: Reason[] = [];
      // 무주택
      if (e.noHome === null) R.push({ state: 'unknown', text: '주택 보유 요건은 기관 공지로 확인' });
      else if (e.noHome) {
        if (c.noHome === true) R.push({ state: 'ok', text: '무주택' });
        else if (c.noHome === false) R.push({ state: 'fail', text: '무주택 가구 대상' });
        else R.push({ state: 'unknown', text: '무주택 요건 확인 필요(기존 주택 처분 시점)' });
      }
      // 출산
      if (e.birth) {
        if (c.birth2y === true) R.push({ state: 'ok', text: '2년 내 출산' });
        else if (c.birth2y === false) R.push({ state: 'fail', text: '신청일 기준 2년 내 출산 가구 대상' });
        else R.push({ state: 'unknown', text: '출산 요건 확인 필요' });
      }
      // 소득
      if (e.income === null || e.income.base === null) R.push({ state: 'unknown', text: '소득 요건은 기관 공지로 확인' });
      else if (c.income === null) R.push({ state: 'unknown', text: '소득을 넣으면 판정할 수 있어요' });
      else {
        const caps = [e.income.base];
        if (c.first && e.income.first) caps.push(e.income.first);
        if ((c.kids ?? 0) >= 2 && e.income.kids2) caps.push(e.income.kids2);
        if (c.married7 && e.income.newlywed) caps.push(e.income.newlywed);
        const cap = Math.max(...caps);
        if (c.income <= cap) R.push({ state: 'ok', text: `소득 ${eok(cap)} 이하` });
        else if (e.income.dual && c.income <= e.income.dual) R.push({ state: 'unknown', text: `소득 ${eok(cap)} 초과 · 맞벌이면 ${eok(e.income.dual)}까지` });
        else R.push({ state: 'fail', text: `소득 ${eok(cap)} 초과` });
        if (c.joint === false) R.push({ state: 'unknown', text: '부부합산 소득으로 다시 확인' });
      }
      // 주택 가격
      if (e.price) {
        if (c.price === null) R.push({ state: 'unknown', text: '주택 가격 확인 필요' });
        else {
          const caps = [e.price.base];
          if ((c.kids ?? 0) >= 2 && e.price.kids2) caps.push(e.price.kids2);
          if (c.married7 && e.price.newlywed) caps.push(e.price.newlywed);
          const cap = Math.max(...caps);
          R.push(c.price <= cap ? { state: 'ok', text: `주택 가격 ${eok(cap)} 이하` } : { state: 'fail', text: `주택 가격 ${eok(cap)} 초과` });
        }
      }
      // 전세보증금
      if (e.deposit) {
        const cap = c.capital ? e.deposit.cap : e.deposit.loc;
        const where = c.capital ? '수도권' : '지방';
        if (c.deposit === null) R.push({ state: 'unknown', text: '보증금 확인 필요' });
        else R.push(c.deposit <= cap ? { state: 'ok', text: `보증금 ${where} ${eok(cap)} 이하` } : { state: 'fail', text: `보증금 ${where} ${eok(cap)} 초과` });
      } else if (c.purpose === 'jeonse') R.push({ state: 'unknown', text: '보증금 요건은 기관 공지로 확인' });

      const verdict: Verdict = R.some((r) => r.state === 'fail') ? 'no' : R.some((r) => r.state === 'unknown') ? 'check' : 'yes';
      const rate = item.rates.find((r) => (c.purpose === 'jeonse' ? r.label === '전세' : r.label !== '전세')) ?? item.rates[0];
      out.push({ id: item.id, name: item.name, org: item.org, url: item.url, linkText: item.linkText,
        rates: `${rate.label === '연' ? '' : `${rate.label} `}연 ${rate.text}`, verdict, reasons: R, notes: e.notes });
    }
  }
  const order: Record<Verdict, number> = { yes: 0, check: 1, no: 2 };
  return out.sort((x, y) => order[x.verdict] - order[y.verdict]);
}

/** 위저드 답 → 정책대출 판정 조건 (구입·전세만, 구입은 '확인할까요'에 예일 때) */
export function policyCondOf(a: Answers): PolicyCond | null {
  const yn = (v: string | undefined) => (v === 'y' ? true : v === 'n' ? false : null);
  if (a.p === 'buy' && a.pol === 'y') {
    return { purpose: 'buy', noHome: a.hold === 'none' ? true : a.hold === 'cond' ? null : false, income: Number(a.inc), joint: yn(a.joint),
      price: Number(a.price), deposit: null, capital: isCapital(a.sido), first: a.first === 'y', married7: yn(a.mar), birth2y: yn(a.birth), kids: Number(a.kids) };
  }
  if (a.p === 'jeonse') {
    return { purpose: 'jeonse', noHome: yn(a.nh), income: Number(a.inc), joint: yn(a.joint), price: null, deposit: Number(a.dep),
      capital: isCapital(a.sido), first: false, married7: yn(a.mar), birth2y: yn(a.birth), kids: Number(a.kids) };
  }
  return null;
}

/** 잔금일까지 남은 일수(오늘 0, 지났으면 음수). 없으면 null */
export const dday = (a: Answers, today: string) => (a.date && isDateStr(a.date) ? diffDays(today, a.date) : null);
