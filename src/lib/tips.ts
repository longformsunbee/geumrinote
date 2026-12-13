// 금리공감 '금리 꿀팁' 규칙 (설계안 docs/TIPS_COMMUNITY_PLAN.md, 2026-12-13 1단계).
// 값·검사식은 supabase/rate_tips.sql 과 같아야 한다(tests/tips.test.ts 가 대조한다).
// 화면 검사는 안내용이고, 실제로 막는 것은 DB 다(화면을 우회해도 DB 트리거가 막는다).

export const TIP_KINDS = [
  { v: 'refi', label: '대환 후기' },
  { v: 'policy_use', label: '정책대출 활용' },
  { v: 'got_rate', label: '실제 받은 금리' },
  { v: 'deposit_switch', label: '예금·적금 갈아타기' },
  { v: 'limit_reject', label: '한도·거절 후기' },
] as const;

export const TIP_PRODUCTS = [
  { v: 'mortgage', label: '주담대' },
  { v: 'jeonse', label: '전세' },
  { v: 'policy', label: '정책대출' },
  { v: 'deposit', label: '예금·적금' },
  { v: 'etc_secured', label: '기타 담보' },
] as const;

export const TIP_TAGS = [
  { v: 'newlywed', label: '신혼부부' },
  { v: 'first_home', label: '생애최초' },
  { v: 'refi', label: '대환' },
  { v: 'policy', label: '정책대출' },
  { v: 'one_home', label: '1주택' },
  { v: 'multi_child', label: '다자녀' },
  { v: 'biz', label: '사업자' },
  { v: 'jeonse', label: '전세' },
  { v: 'balance', label: '잔금' },
] as const;

/** pending 검수 대기 · revise 수정 요청 · published 공개 · rejected 반려 · hidden 숨김 */
export const TIP_STATUSES = [
  { v: 'pending', label: '검수 대기' },
  { v: 'revise', label: '수정 요청' },
  { v: 'published', label: '공개' },
  { v: 'rejected', label: '반려' },
  { v: 'hidden', label: '숨김' },
] as const;

/** 운영자가 반려·수정 요청할 때 고르는 사유(자유 입력도 200자까지 받는다) */
export const TIP_REVIEW_REASONS = [
  '홍보·영업 글로 보여요',
  '연락처나 링크가 있어요',
  '직접 겪은 일인지 알기 어려워요',
  '금리·대출과 관계없는 글이에요',
  '같은 내용의 글이 이미 있어요',
  '개인정보가 들어 있어요',
] as const;

export const TIP_LIMITS = {
  title: { min: 4, max: 60 },
  oneLiner: { min: 10, max: 80 },
  body: { min: 50, max: 3000 },
  institution: { min: 2, max: 30 },
  tags: { min: 1, max: 3 },
  rate: { min: 0.5, max: 20 },
  note: { max: 200 },
  summary: { max: 300 },
  reportReason: { min: 2, max: 300 },
} as const;

/** 도배 방지: 10분에 2개, 하루 5개 (운영자 제외) */
export const TIP_RATE_LIMIT = { n: 2, min: 10, day: 5, label: '꿀팁' } as const;
export const TIP_REPORT_DAY_LIMIT = 20;
/** 기준 월은 이 달보다 이를 수 없다 */
export const TIP_MIN_MONTH = '2015-01';

export const TIP_DISCLAIMER =
  '개인 경험 공유이며 실제 금리는 개인 조건에 따라 다릅니다. 공시 금리가 아니며, 작성 시점(기준 월) 기준입니다.';
export const TIP_CONFIRM_TEXT = '직접 겪은 일이며, 금융회사·대출모집인으로서 홍보하는 글이 아니에요';

/**
 * 자동 검사 규칙. on='digits' 는 띄어쓰기·점·하이픈을 지운 글에, 'text' 는 소문자로 바꾼 글에 건다.
 * '채권최고액'은 법률 용어라 검사 전에 지운다. 식은 JS 정규식과 Postgres 정규식에서 똑같이 동작하는 것만 쓴다.
 */
export const TIP_BLOCK_RULES: readonly { label: string; on: 'digits' | 'text'; re: string }[] = [
  { label: '전화번호', on: 'digits', re: '01[016789][0-9]{7,8}' },
  { label: '전화번호', on: 'text', re: '(^|[^0-9])0[2-6][0-9]?[ .\\-][0-9]{3,4}[ .\\-][0-9]{4}([^0-9]|$)' },
  { label: '전화번호', on: 'text', re: '(^|[^0-9])1[5-9][0-9]{2}-[0-9]{4}([^0-9]|$)' },
  { label: '링크·주소', on: 'text', re: 'https?://' },
  { label: '링크·주소', on: 'text', re: 'www\\.' },
  { label: '링크·주소', on: 'text', re: '[a-z0-9]\\.(com|net|org|kr|me|io|ly|shop|xyz|link|site)([^a-z]|$)' },
  { label: '메신저 아이디·오픈채팅', on: 'text', re: 'open\\.kakao' },
  { label: '메신저 아이디·오픈채팅', on: 'text', re: '오픈\\s*(채팅|톡)' },
  { label: '메신저 아이디·오픈채팅', on: 'text', re: '(카톡|카카오톡|라인|텔레그램)\\s*(아이디|id)' },
  { label: '메신저 아이디·오픈채팅', on: 'text', re: '텔레그램' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '연락\\s*(주세요|주시면|바랍니다)' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '문의\\s*(주세요|주시면|는|환영)' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '상담\\s*(해\\s*드려요|해\\s*드립니다|해\\s*드릴게요|가능합니다|문의)' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '쪽지\\s*주세요' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '(^|[^a-z])dm([^a-z]|$)' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '디엠' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '프로필\\s*(참고|확인)' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '모집인\\s*입니다' },
  { label: '홍보·연락 유도 표현', on: 'text', re: '수수료\\s*없이' },
  { label: '금지어(최저)', on: 'text', re: '최저' },
  { label: '금지어(최고)', on: 'text', re: '최고' },
  { label: '금지어(최다)', on: 'text', re: '최다' },
  { label: '금지어(무조건)', on: 'text', re: '무조건' },
  { label: '금지어(보장)', on: 'text', re: '보장' },
  { label: '금지어(No.1)', on: 'text', re: 'no\\.?\\s?1|넘버원' },
  { label: '금지어(100%)', on: 'text', re: '100\\s?%' },
];

const COMPILED = TIP_BLOCK_RULES.map((r) => ({ ...r, rx: new RegExp(r.re) }));

/** 글에서 걸리는 규칙 이름(중복 없이). DB 는 첫 번째로 걸린 것 하나만 알려 준다. */
export function findTipBlocked(s: string): string[] {
  const t = (s ?? '').toLowerCase().replaceAll('채권최고액', '');
  const d = (s ?? '').toLowerCase().replace(/[\s.\-]/g, '');
  const out: string[] = [];
  for (const r of COMPILED) {
    if (r.rx.test(r.on === 'digits' ? d : t) && !out.includes(r.label)) out.push(r.label);
  }
  return out;
}

export interface TipInput {
  kind: string;
  product: string;
  baseMonth: string; // 'YYYY-MM'
  tags: string[];
  title: string;
  oneLiner: string;
  body: string;
  institution?: string | null;
  rateGot?: number | null;
  rateBefore?: number | null;
  confirmed: boolean;
}

/** 서울 기준 이번 달 'YYYY-MM' */
export function seoulMonth(now: Date = new Date()): string {
  const k = new Date(now.getTime() + 9 * 3600_000);
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, '0')}`;
}

const len = (s: string | null | undefined) => [...(s ?? '').trim()].length;

function checkLen(name: string, s: string, l: { min: number; max: number }): string | null {
  const n = len(s);
  if (n < l.min) return `${name}은(는) ${l.min}자 이상 적어 주세요.`;
  if (n > l.max) return `${name}은(는) ${l.max}자까지 쓸 수 있어요.`;
  return null;
}

function checkRate(name: string, v: number | null | undefined): string | null {
  if (v == null) return null;
  if (!Number.isFinite(v) || v < TIP_LIMITS.rate.min || v > TIP_LIMITS.rate.max) {
    return `${name}는 ${TIP_LIMITS.rate.min}~${TIP_LIMITS.rate.max}% 사이로 적어 주세요.`;
  }
  if (Math.round(v * 100) !== Math.round(v * 1000) / 10) return `${name}는 소수 둘째 자리까지 적어 주세요.`;
  return null;
}

/** 글쓰기 화면용 확인. 빈 배열이면 올릴 수 있다(욕설·도배는 DB 가 따로 막는다). */
export function validateTip(x: TipInput, now: Date = new Date()): string[] {
  const e: string[] = [];
  if (!TIP_KINDS.some((k) => k.v === x.kind)) e.push('꿀팁 종류를 골라 주세요.');
  if (!TIP_PRODUCTS.some((k) => k.v === x.product)) e.push('상품 구분을 골라 주세요.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.baseMonth ?? '')) e.push('기준 월을 골라 주세요.');
  else if (x.baseMonth > seoulMonth(now)) e.push('기준 월은 이번 달까지만 고를 수 있어요.');
  else if (x.baseMonth < TIP_MIN_MONTH) e.push('기준 월은 2015년 1월부터 고를 수 있어요.');
  const tags = x.tags ?? [];
  if (tags.length < TIP_LIMITS.tags.min || tags.length > TIP_LIMITS.tags.max) e.push('상황 태그는 1~3개 골라 주세요.');
  else if (tags.some((t) => !TIP_TAGS.some((k) => k.v === t)) || new Set(tags).size !== tags.length) e.push('상황 태그를 다시 골라 주세요.');
  for (const m of [
    checkLen('제목', x.title, TIP_LIMITS.title),
    checkLen('한 줄 팁', x.oneLiner, TIP_LIMITS.oneLiner),
    checkLen('본문', x.body, TIP_LIMITS.body),
    x.institution ? checkLen('금융회사', x.institution, TIP_LIMITS.institution) : null,
    checkRate('받은 금리', x.rateGot),
    checkRate('기존 금리', x.rateBefore),
  ]) if (m) e.push(m);
  if (!x.confirmed) e.push('확인 칸에 체크해 주세요.');
  const hit = findTipBlocked([x.title, x.oneLiner, x.body, x.institution ?? ''].join('\n'));
  if (hit.length) e.push(`올릴 수 없는 내용이 있어요: ${hit.join(', ')}`);
  return e;
}

// ───────── 화면용 (2단계: /tips/ 목록·글) ─────────

/** 빌드 때 공개 글로 읽어 오는 모양(supabase rate_tips + 글쓴이 닉네임) */
export interface PublicTip {
  id: number; kind: string; product: string; base_month: string; tags: string[];
  title: string; one_liner: string; body: string; institution: string | null;
  rate_got: number | string | null; rate_before: number | string | null;
  summary: string | null; is_operator: boolean; empathy_count: number;
  created_at: string; updated_at: string; published_at: string | null;
  author: { nickname: string } | null;
}

const lab = (list: readonly { v: string; label: string }[], v: string) => list.find((x) => x.v === v)?.label ?? v;
export const kindLabel = (v: string) => lab(TIP_KINDS, v);
export const productLabel = (v: string) => lab(TIP_PRODUCTS, v);
export const tagLabel = (v: string) => lab(TIP_TAGS, v);

/** '2026-11-01' → '2026년 11월 기준' */
export const monthLabel = (d: string): string => {
  const m = /^(\d{4})-(\d{2})/.exec(d ?? '');
  return m ? `${m[1]}년 ${Number(m[2])}월 기준` : '';
};
/** 3.8 → '3.80%' (없으면 null) */
export const fmtTipRate = (v: number | string | null | undefined): string | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : null;
};
/** 기존 금리 → 받은 금리 차이(%p). 둘 다 있을 때만 */
export const rateDiff = (got: number | string | null, before: number | string | null): string | null => {
  if (got == null || before == null || got === '' || before === '') return null;
  const d = Math.round((Number(got) - Number(before)) * 100) / 100;
  if (!Number.isFinite(d) || d === 0) return null;
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}%p`;
};

/** 상품 구분별로 이어 볼 금리 비교 화면(사이트 안 주소) */
export const PRODUCT_COMPARE: Record<string, { href: string; label: string }> = {
  mortgage: { href: 'loans/mortgage/', label: '주택담보대출 금리 비교' },
  jeonse: { href: 'loans/jeonse/', label: '전세대출 금리 비교' },
  policy: { href: 'loans/policy/', label: '정책대출 금리 비교' },
  deposit: { href: 'rates/', label: '금리 비교' },
  etc_secured: { href: 'rates/', label: '금리 비교' },
};

/** 목록 순서: 공개된 때 최신순(같으면 번호 큰 순) */
export const sortTips = (xs: PublicTip[]): PublicTip[] =>
  [...xs].sort((a, b) => (b.published_at ?? b.created_at).localeCompare(a.published_at ?? a.created_at) || b.id - a.id);

/** 공감 많은 순(같으면 최신) — 홈 띠·비교 화면 연결에 쓴다 */
export const topTips = (xs: PublicTip[], n = 3): PublicTip[] =>
  sortTips(xs).sort((a, b) => b.empathy_count - a.empathy_count).slice(0, n);

/** 글 화면 구조화 데이터(DiscussionForumPosting). 기준 월·공감 수를 함께 싣는다. */
export function tipLd(t: PublicTip, pageUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    headline: t.title,
    text: `${t.one_liner}\n\n${t.body}`,
    url: pageUrl,
    datePublished: t.published_at ?? t.created_at,
    dateModified: t.updated_at,
    author: { '@type': 'Person', name: t.author?.nickname ?? '회원' },
    about: [productLabel(t.product), kindLabel(t.kind), monthLabel(t.base_month)].filter(Boolean),
    interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/LikeAction', userInteractionCount: t.empathy_count },
  };
}

// ───────── 글쓰기 (3단계) ─────────

/** 금융회사 고르기 목록. 직접 입력은 받지 않는다(홍보·개인정보 방지). 은행은 금리 비교에 나오는 은행과 같다(테스트가 대조). */
export const TIP_INSTITUTIONS = [
  'KB국민은행', '신한은행', '하나은행', '우리은행', 'NH농협은행', 'IBK기업은행', 'SC제일은행', 'Sh수협은행',
  'iM뱅크', 'BNK부산은행', 'BNK경남은행', '광주은행', '전북은행', '제주은행', '카카오뱅크', '케이뱅크', '토스뱅크',
  '주택도시기금(정책대출)', '한국주택금융공사', '지역 농·축협', '새마을금고', '신협', '지역 수협', '산림조합',
  '저축은행', '보험사', '캐피탈·카드사', '기타',
] as const;

/** 로그인 뒤 돌아갈 곳은 사이트 안 주소만 */
export const safeNext = (s: string | null | undefined): string => {
  if (!s || !s.startsWith('/') || s.startsWith('//') || s.startsWith('/\\')) return '/tips/';
  return s;
};

/** 화면 입력 → DB 칸 */
export const tipToRow = (x: TipInput) => ({
  kind: x.kind, product: x.product, base_month: `${x.baseMonth}-01`, tags: x.tags,
  title: x.title.trim(), one_liner: x.oneLiner.trim(), body: x.body.trim(),
  institution: x.institution || null, rate_got: x.rateGot ?? null, rate_before: x.rateBefore ?? null,
});

/** 내 글 화면에서 쓰는 상태 안내 */
export const TIP_STATUS_HELP: Record<string, string> = {
  pending: '운영자가 확인하고 있어요. 공개되기 전까지는 고치거나 지울 수 있어요.',
  revise: '운영자가 고쳐 달라고 했어요. 사유를 보고 고치면 다시 검수 대기로 가요.',
  published: '공개됐어요. 사이트에는 다음 반영 때(보통 1시간 안) 올라가요. 공개된 글은 고칠 수 없지만 지울 수는 있어요.',
  rejected: '공개하지 않기로 했어요. 사유를 확인해 주세요. 지울 수 있어요.',
  hidden: '신고나 운영 원칙 때문에 지금은 숨겨져 있어요. 지우고 싶으면 개인정보 보호책임자에게 요청해 주세요.',
};

// ───────── 운영자 검수 화면 (4단계: /tips/admin/) ─────────

export const ADMIN_TABS = [
  { v: 'pending', label: '검수 대기' },
  { v: 'revise', label: '수정 요청' },
  { v: 'published', label: '공개' },
  { v: 'hidden', label: '숨김' },
  { v: 'rejected', label: '반려' },
  { v: 'reports', label: '신고' },
  { v: 'worry', label: '같은 고민' },
  { v: 'poll', label: '체감 투표' },
  { v: 'recv', label: '받은 금리' },
] as const;

/** 반려·수정 요청·숨김 사유: 고른 사유 + 덧붙인 말. DB 한도(200자)를 넘으면 error */
export function reviewNote(reason: string, extra: string): { note: string; error: string | null } {
  const r = reason.trim(), x = extra.trim();
  const note = r && x ? `${r} — ${x}` : r || x;
  const error = [...note].length > TIP_LIMITS.note.max ? `사유는 ${TIP_LIMITS.note.max}자까지 쓸 수 있어요.` : null;
  return { note, error };
}

/** 승인 전에 운영자가 눈으로 볼 것(자동 검사가 못 잡는 것) */
export const ADMIN_CHECKLIST = [
  '직접 겪은 일로 읽히는지 (광고·대필로 보이면 반려)',
  '이름·전화번호·주소·계좌 같은 개인정보가 없는지',
  '특정 금융회사·모집인을 소개하거나 연결해 주는 글이 아닌지',
  '금리 숫자가 기준 월과 맞는지 (터무니없으면 수정 요청)',
] as const;

// ───────── 다른 화면에서 꿀팁으로 연결 (5단계) ─────────
// 원칙(설계안 0·1번): 금리 비교가 주인공. 꿀팁 연결은 비교표·계산기 '아래'에 한 줄만, 글이 있을 때만 보인다.

/** 은행 이름 옆 '후기 N'은 그 은행 꿀팁이 2건 이상일 때만 */
export const BANK_REVIEW_MIN = 2;
/** 홈 '내 금리, 이렇게 받았다' 띠는 공개 꿀팁이 3건 이상일 때만 */
export const HOME_STRIP_MIN = 3;

/** 꿀팁 고르는 조건(목록 주소의 ?product=&kind=&tag=&inst= 와 같다) */
export interface TipMatch { product?: string; kind?: string; tag?: string; inst?: string }
const MATCH_KEYS = ['product', 'kind', 'tag', 'inst'] as const;

export const matchTip = (t: { product: string; kind: string; tags: readonly string[]; institution: string | null }, m: TipMatch): boolean =>
  (!m.product || t.product === m.product) && (!m.kind || t.kind === m.kind)
  && (!m.tag || t.tags.includes(m.tag)) && (!m.inst || t.institution === m.inst);

/** 조건 → 목록 주소(사이트 안 경로). 예: { kind: 'refi' } → 'tips/?kind=refi' */
export const tipsPath = (m: TipMatch): string => {
  const q = new URLSearchParams();
  for (const k of MATCH_KEYS) if (m[k]) q.set(k, m[k]!);
  const s = q.toString();
  return s ? `tips/?${s}` : 'tips/';
};

/** 주소의 검색 조건 읽기(목록 화면). 정해진 값만 받는다 */
export const readTipMatch = (search: string): TipMatch => {
  const q = new URLSearchParams(search), m: TipMatch = {};
  const p = q.get('product'), k = q.get('kind'), g = q.get('tag'), i = q.get('inst');
  if (p && TIP_PRODUCTS.some((x) => x.v === p)) m.product = p;
  if (k && TIP_KINDS.some((x) => x.v === k)) m.kind = k;
  if (g && TIP_TAGS.some((x) => x.v === g)) m.tag = g;
  if (i && (TIP_INSTITUTIONS as readonly string[]).includes(i)) m.inst = i;
  return m;
};

/** 조건을 사람이 읽는 말로. 예: '주담대 · 대환 후기 · 잔금 관련 · 국민은행' */
export const matchLabel = (m: TipMatch): string =>
  [m.product && productLabel(m.product), m.kind && kindLabel(m.kind), m.tag && `${tagLabel(m.tag)} 관련`, m.inst].filter(Boolean).join(' · ');

/** 은행별 꿀팁 수(BANK_REVIEW_MIN 이상인 은행만). 금리 비교표의 '후기 N' */
export const bankTipCounts = (tips: readonly PublicTip[], product: string): Record<string, number> => {
  const n: Record<string, number> = {};
  for (const t of tips) if (t.product === product && t.institution) n[t.institution] = (n[t.institution] ?? 0) + 1;
  return Object.fromEntries(Object.entries(n).filter(([, c]) => c >= BANK_REVIEW_MIN));
};

/** 화면별로 이어 줄 꿀팁 (상품 안내 loans/*, 계산기 tools/*). 없는 화면은 연결하지 않는다 */
export const PAGE_TIP_MATCH: Record<string, TipMatch> = {
  'loans/mortgage': { product: 'mortgage' },
  'loans/jeonse': { product: 'jeonse' },
  'loans/policy': { product: 'policy' },
  'loans/refinance': { kind: 'refi' },
  'loans/balance': { tag: 'balance' },
  'loans/business-apt': { tag: 'biz' },
  'tools/payment': { product: 'mortgage' },
  'tools/limit': { kind: 'limit_reject' },
  'tools/refinance': { kind: 'refi' },
  'tools/biz-refinance': { tag: 'biz' },
  'tools/prepayment': { kind: 'refi' },
  'tools/timeline': { tag: 'balance' },
};

/** 금리 비교표 상품 → 꿀팁 상품 (신용대출은 꿀팁 상품이 없어 연결하지 않음) */
export const RATES_TIP_PRODUCT: Record<string, string> = { mortgage: 'mortgage', jeonse: 'jeonse' };

/** 금리 꿀팁(카카오 로그인)을 실제로 여는 날 'YYYY-MM-DD'. 7단계 배포 때 채운다.
    비어 있으면 개인정보처리방침·이용안내에 '여는 날부터 적용'으로만 적는다(날짜를 지어내지 않음). */
export const TIPS_OPEN_DATE: string = '2026-12-13';

/** 공개 글 '신고하기'에서 고르는 사유 */
export const TIP_REPORT_REASONS = [
  '홍보·영업 글 같아요',
  '연락처나 링크가 있어요',
  '개인정보가 들어 있어요',
  '사실이 아닌 것 같아요',
  '욕설이나 비방이 있어요',
] as const;

/** 신고 사유 = 고른 사유 + 덧붙인 말 (DB 2~300자) */
export function reportReason(choice: string, extra: string): { reason: string; error: string | null } {
  const c = choice.trim(), x = extra.trim();
  const reason = c && x ? `${c} — ${x}` : c || x;
  const len = [...reason].length;
  const { min, max } = TIP_LIMITS.reportReason;
  const error = len < min ? '신고 사유를 골라 주세요.' : len > max ? `사유는 ${max}자까지 쓸 수 있어요.` : null;
  return { reason, error };
}
