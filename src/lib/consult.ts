// 상담신청 (GUIDE 13장). 구글폼 "금리노트 상담신청" formResponse 로 no-cors POST.
// 폼의 5개 항목은 모두 필수이므로 사이트가 항상 빈 값 없이 채워 보낸다(13-1). 화면과 분리해 테스트한다.

export const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdzvHAgdb2ydOUYur48LZFYeoZ-eaOCxF28WRj9-w6We6166g/formResponse';
export const ENTRY = {
  name: 'entry.649637365',
  phone: 'entry.1334701645',
  product: 'entry.1579934754',
  time: 'entry.1869935424',
  consent: 'entry.1588966265',
} as const;
export type Field = keyof typeof ENTRY;
/** 화면에서 검사하는 칸(구글폼 항목 + 이메일). 이메일은 폼에 따로 항목이 없어 '상품' 칸에 함께 넣는다. */
export type InputField = Field | 'email';

/** 사이트에 공개하는 문의처 (2026-12-04 운영자 지정) */
export const CONTACT_PHONE = '010-4338-1447';
/** 같은 기기에서 다시 보낼 수 있을 때까지(ms) */
export const RESEND_MS = 60_000;

export const PRODUCTS = [
  // 화면 버튼과 응답 시트에 그대로 들어가는 이름 (2026-12-05 사용자 지정: "금리"를 붙인다. 폼 항목은 단답형이라 바꿔도 됨)
  { v: 'mortgage', label: '주택담보대출금리' },
  { v: 'balance', label: '잔금대출금리' },
  { v: 'jeonse', label: '전세자금대출금리' },
  { v: 'credit', label: '신용대출금리' },
  { v: 'refinance', label: '대환대출금리(갈아타기)' },
  { v: 'policy', label: '정책대출금리' },
  { v: 'bizapt', label: '사업자 아파트담보대출금리' },
  { v: 'land', label: '토지담보대출금리' },
] as const;
export type ProductCode = (typeof PRODUCTS)[number]['v'];
/** 청약 단지 중도금 신청(상담 화면 버튼에는 없고 /apply/ 신청 화면에서만 쓴다). 응답 시트 '상품' 칸에 이 이름이 들어간다. */
export const LEAD_PRODUCTS = [
  { v: 'interimPartner', label: '중도금 금리 비교 자료 요청(시행사·분양)' },
  { v: 'interimWinner', label: '중도금 금리 비교 신청(당첨자)' },
  // 재건축·재개발 (/redev/)
  { v: 'redevMember', label: '정비사업 이주비·사업비 금리 비교 신청(조합원)' },
  { v: 'redevBuyer', label: '정비사업 중도금 금리 비교 신청(일반분양)' },
  { v: 'redevUnion', label: '정비사업 금융 금리 비교 자료 요청(조합·추진위)' },
] as const;
/** 중도금 신청서 요약 글자 수 한도(회사·단지·이메일·요청 내용이 들어간다) */
export const LEAD_SUMMARY_MAX = 300;
/** 이메일 형식 검사 (2026-12-09부터 모든 금리 비교 신청에서 필수: 결과자료를 이메일로 보낸다) */
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
export const isLead = (v: string) => LEAD_PRODUCTS.some((p) => p.v === v);
export const productLabel = (v: string) => [...PRODUCTS, ...LEAD_PRODUCTS].find((p) => p.v === v)?.label ?? null;

/** 조건 입력 목적 → 상담 상품 */
export const PURPOSE_PRODUCT: Record<string, ProductCode> = { buy: 'balance', refi: 'refinance', jeonse: 'jeonse', biz: 'bizapt', living: 'mortgage' };

export const TIMES = ['언제든', '오전 (9~12시)', '오후 (12~18시)', '저녁 (18시 이후)'] as const;

/** 휴대폰: 숫자만 남겨 010으로 시작하는 10~11자리만 허용 → "010-1234-5678". 아니면 null */
export function formatPhone(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  if (!/^010\d{7,8}$/.test(d)) return null;
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

/** 결과 요약 문자열 정리: 제어문자 제거, 공백 정리, 글자 수 제한(기본 80자) */
export function cleanSummary(s: string | null | undefined, max = 80): string {
  return (s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

const pad = (n: number) => String(n).padStart(2, '0');
/** "동의함 (2026-12-04 16:30)" (현지 시각) */
export const consentValue = (d: Date) =>
  `동의함 (${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())})`;

export interface ConsultInput {
  name: string;
  phone: string;
  product: string;        // ProductCode
  time: string;
  consent: boolean;
  email: string;          // 결과자료 받을 이메일(필수)
  website: string;        // 숨김 칸(스팸 봇만 채움)
  summary?: string;       // 계산 결과 요약(함께 보내기를 켰을 때만)
  attachSummary?: boolean;
  report?: string;        // 금리 비교 결과자료 링크(조건 입력 결과에서 왔고 요약 보내기를 켰을 때만)
}
export type Errors = Partial<Record<InputField, string>>;

/** 결과자료 링크는 우리 사이트 결과 화면만 받는다 */
export const isReportLink = (s: string) => /^https:\/\/rate\.bankapt\.co\.kr\/check\/result\/\?[\w%=&.~+-]+$/.test(s) || /^http:\/\/localhost:\d+\/check\/result\/\?[\w%=&.~+-]+$/.test(s);

/** 화면 검사: 칸별 오류 문구 */
export function validate(i: ConsultInput): Errors {
  const e: Errors = {};
  if (!i.name.trim()) e.name = '이름을 입력해 주세요.';
  if (!formatPhone(i.phone)) e.phone = '010으로 시작하는 휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)';
  if (!i.email.trim()) e.email = '금리 비교 결과자료를 받을 이메일 주소를 입력해 주세요.';
  else if (!isEmail(i.email) || i.email.trim().length > 60) e.email = '이메일 주소를 다시 확인해 주세요. (예: name@naver.com)';
  if (!productLabel(i.product)) e.product = '궁금한 금리 종류를 골라 주세요.';
  if (!(TIMES as readonly string[]).includes(i.time)) e.time = '연락 가능 시간을 골라 주세요.';
  if (!i.consent) e.consent = '개인정보 수집·이용에 동의해 주셔야 신청할 수 있습니다.';
  return e;
}

/** 보낼 값 5개 */
export function buildValues(i: ConsultInput, now: Date): Record<Field, string> {
  const label = productLabel(i.product) ?? '';
  const sum = i.attachSummary ? cleanSummary(i.summary, isLead(i.product) ? LEAD_SUMMARY_MAX : 80) : '';
  return {
    name: i.name.trim().slice(0, 40),
    phone: formatPhone(i.phone) ?? '',
    product: [label, `이메일 ${i.email.trim()}`, sum, i.attachSummary && i.report && isReportLink(i.report) ? `결과자료 ${i.report}` : '']
      .filter(Boolean).join(' | '),
    time: i.time,
    consent: i.consent ? consentValue(now) : '',
  };
}

/** 전송 직전 최종 검사: 비어 있는 항목 이름들(없으면 빈 배열) */
export function assertAllFilled(v: Record<Field, string>): Field[] {
  return (Object.keys(ENTRY) as Field[]).filter((k) => !v[k] || !v[k].trim());
}

export type SubmitResult =
  | { ok: true; sent: boolean }                       // sent=false: 스팸 봇(숨김 칸)이라 보내지 않음
  | { ok: false; reason: 'invalid'; errors: Errors }
  | { ok: false; reason: 'empty'; fields: Field[] }
  | { ok: false; reason: 'tooSoon'; waitSec: number }
  | { ok: false; reason: 'network'; message: string };

export interface Deps {
  send: (url: string, body: URLSearchParams) => Promise<void>;
  now: () => Date;
  lastSent: () => number | null;
  markSent: (t: number) => void;
}

/** 검사 → 스팸·재전송 차단 → 최종 빈 값 검사 → 전송. 하나라도 걸리면 send를 부르지 않는다 */
export async function submitConsult(i: ConsultInput, d: Deps): Promise<SubmitResult> {
  const errors = validate(i);
  if (Object.keys(errors).length) return { ok: false, reason: 'invalid', errors };
  if (i.website.trim()) return { ok: true, sent: false };
  const now = d.now();
  const last = d.lastSent();
  if (last !== null && now.getTime() - last < RESEND_MS) {
    return { ok: false, reason: 'tooSoon', waitSec: Math.ceil((RESEND_MS - (now.getTime() - last)) / 1000) };
  }
  const v = buildValues(i, now);
  const empty = assertAllFilled(v);
  if (empty.length) return { ok: false, reason: 'empty', fields: empty };
  const body = new URLSearchParams();
  (Object.keys(ENTRY) as Field[]).forEach((k) => body.set(ENTRY[k], v[k]));
  try {
    await d.send(FORM_URL, body);
  } catch (err) {
    const abort = err instanceof Error && err.name === 'AbortError';
    return { ok: false, reason: 'network', message: abort ? '인터넷이 느려 접수 확인이 늦어지고 있습니다. 잠시 후 다시 눌러 주세요.' : '접수 중 문제가 생겼습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.' };
  }
  d.markSent(now.getTime());
  return { ok: true, sent: true };
}
