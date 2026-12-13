// 금리 꿀팁 화면 규칙(src/lib/tips.ts)과 DB 규칙(supabase/rate_tips.sql)이 같은지, 자동 검사가 맞게 거르는지 본다.
import { describe, it, expect } from 'vitest';
import {
  TIP_KINDS, TIP_PRODUCTS, TIP_TAGS, TIP_STATUSES, TIP_LIMITS, TIP_RATE_LIMIT, TIP_BLOCK_RULES,
  findTipBlocked, validateTip, seoulMonth, type TipInput,
} from '../src/lib/tips';

const SQL = Object.values(import.meta.glob<string>('/supabase/rate_tips.sql', { query: '?raw', import: 'default', eager: true }))[0];

const ok: TipInput = {
  kind: 'refi', product: 'mortgage', baseMonth: '2026-11', tags: ['refi', 'one_home'],
  title: '5년 고정에서 변동으로 갈아탄 후기',
  oneLiner: '중도상환수수료 면제 기간을 먼저 확인했어요',
  body: '기존 대출이 3년 지나 중도상환수수료가 없어진 뒤에 갈아탔어요. 은행 세 곳 금리를 비교했고, 우대 조건(급여이체·카드)을 맞추니 0.4%p 정도 낮아졌어요.',
  institution: '국민은행', rateGot: 3.85, rateBefore: 4.25, confirmed: true,
};

describe('자동 검사 (막아야 하는 글)', () => {
  it('휴대전화 번호 — 붙여 쓰기, 하이픈, 띄어쓰기, 점', () => {
    for (const s of ['01012345678 로', '010-1234-5678', '010 1234 5678', '0 1 0 . 1 2 3 4 . 5 6 7 8', '연락처 011-123-4567']) {
      expect(findTipBlocked(s), s).toContain('전화번호');
    }
  });
  it('일반·대표 전화번호', () => {
    expect(findTipBlocked('02-123-4567로')).toContain('전화번호');
    expect(findTipBlocked('031 123 4567')).toContain('전화번호');
    expect(findTipBlocked('1588-1234 번')).toContain('전화번호');
  });
  it('링크·메신저', () => {
    expect(findTipBlocked('https://example.kr 참고')).toContain('링크·주소');
    expect(findTipBlocked('www.blog 에서')).toContain('링크·주소');
    expect(findTipBlocked('loan-shop.com 가보세요')).toContain('링크·주소');
    expect(findTipBlocked('open.kakao.com/o/abc')).toContain('메신저 아이디·오픈채팅');
    expect(findTipBlocked('오픈 채팅방으로')).toContain('메신저 아이디·오픈채팅');
    expect(findTipBlocked('카톡 아이디 abc')).toContain('메신저 아이디·오픈채팅');
  });
  it('홍보·연락 유도', () => {
    for (const s of ['궁금하면 연락 주세요', '문의는 쪽지로', '상담 해 드려요', 'DM 주세요', '디엠 주세요', '프로필 참고', '저는 대출 모집인입니다']) {
      expect(findTipBlocked(s), s).toContain('홍보·연락 유도 표현');
    }
  });
  it('금지어. 채권최고액은 법률 용어라 통과', () => {
    expect(findTipBlocked('업계 최저 수준')).toContain('금지어(최저)');
    expect(findTipBlocked('승인 100% 확정')).toContain('금지어(100%)');
    expect(findTipBlocked('NO.1 은행')).toContain('금지어(No.1)');
    expect(findTipBlocked('채권최고액이 120%로 잡혔어요')).toEqual([]);
  });
});

describe('자동 검사 (막으면 안 되는 글)', () => {
  it('금리·금액·날짜·기간 숫자', () => {
    for (const s of [
      '금리 3.85%에서 4.25%로', '3억 2,000만원 대출, 30년 원리금균등', '2026.11.30 잔금', '1년 6개월 지나서 갈아탔어요',
      'LTV 70%, DSR 40% 안쪽', '중도상환수수료 1.2%', '0.4%p 내려갔어요', '5년 고정 3.95%', '2026-12-01 실행',
    ]) expect(findTipBlocked(s), s).toEqual([]);
  });
  it('정상적인 후기 문장', () => {
    expect(findTipBlocked(ok.title + ok.oneLiner + ok.body)).toEqual([]);
    expect(findTipBlocked('은행에 문의했더니 서류를 더 내라고 했어요')).toEqual([]);
    expect(findTipBlocked('상담 받아 보니 한도가 줄었어요')).toEqual([]);
    expect(findTipBlocked('admin 화면, random 값')).toEqual([]);
  });
});

describe('글쓰기 확인', () => {
  const now = new Date('2026-12-13T03:00:00Z');
  it('정상 글은 통과', () => expect(validateTip(ok, now)).toEqual([]));
  it('미래 달은 고를 수 없다(서울 기준)', () => {
    expect(validateTip({ ...ok, baseMonth: '2027-01' }, now).join()).toMatch(/이번 달까지/);
    expect(validateTip({ ...ok, baseMonth: '2026-12' }, now)).toEqual([]);
    expect(seoulMonth(new Date('2026-12-31T15:30:00Z'))).toBe('2027-01');
  });
  it('글자 수·태그·금리·확인', () => {
    expect(validateTip({ ...ok, title: '짧' }, now).join()).toMatch(/제목.*4자 이상/);
    expect(validateTip({ ...ok, tags: [] }, now).join()).toMatch(/태그/);
    expect(validateTip({ ...ok, tags: ['refi', 'biz', 'jeonse', 'balance'] }, now).join()).toMatch(/태그/);
    expect(validateTip({ ...ok, tags: ['refi', 'refi'] }, now).join()).toMatch(/태그/);
    expect(validateTip({ ...ok, rateGot: 25 }, now).join()).toMatch(/받은 금리/);
    expect(validateTip({ ...ok, rateGot: 3.855 }, now).join()).toMatch(/소수 둘째/);
    expect(validateTip({ ...ok, confirmed: false }, now).join()).toMatch(/체크/);
    expect(validateTip({ ...ok, body: ok.body + ' 010-1234-5678' }, now).join()).toMatch(/전화번호/);
  });
});

describe('DB 규칙과 화면 규칙이 같다', () => {
  it('SQL 파일을 읽었다', () => expect(SQL.length).toBeGreaterThan(1000));
  it('종류·상품·태그·상태', () => {
    expect(SQL).toContain(`kind in (${TIP_KINDS.map((k) => `'${k.v}'`).join(', ')})`);
    expect(SQL).toContain(`product in (${TIP_PRODUCTS.map((k) => `'${k.v}'`).join(', ')})`);
    expect(SQL).toContain(`array[${TIP_TAGS.map((k) => `'${k.v}'`).join(', ')}]::text[]`);
    expect(SQL).toContain(`status in (${TIP_STATUSES.map((k) => `'${k.v}'`).join(', ')})`);
  });
  it('글자 수·금리 범위·도배 기준', () => {
    const L = TIP_LIMITS;
    expect(SQL).toContain(`char_length(btrim(title)) between ${L.title.min} and ${L.title.max}`);
    expect(SQL).toContain(`char_length(btrim(one_liner)) between ${L.oneLiner.min} and ${L.oneLiner.max}`);
    expect(SQL).toContain(`char_length(btrim(body)) between ${L.body.min} and ${L.body.max}`);
    expect(SQL).toContain(`char_length(btrim(institution)) between ${L.institution.min} and ${L.institution.max}`);
    expect(SQL).toContain(`cardinality(tags) between ${L.tags.min} and ${L.tags.max}`);
    expect(SQL).toContain(`rate_got between ${L.rate.min} and ${L.rate.max}`);
    expect(SQL).toContain(`char_length(review_note) <= ${L.note.max}`);
    expect(SQL).toContain(`char_length(summary) <= ${L.summary.max}`);
    const R = TIP_RATE_LIMIT;
    expect(SQL).toContain(`rate_check('rate_tips', ${R.n}, ${R.min}, ${R.day}, '${R.label}')`);
  });
  it('자동 검사 규칙이 같은 순서·같은 식', () => {
    const block = SQL.split('-- tip_rules:start')[1].split('-- tip_rules:end')[0];
    const rows = [...block.matchAll(/\['([^']+)', '(digits|text)', '([^']+)'\]/g)].map((m) => ({ label: m[1], on: m[2], re: m[3] }));
    expect(rows).toEqual(TIP_BLOCK_RULES.map((r) => ({ label: r.label, on: r.on, re: r.re })));
  });
});

describe('화면 표시', () => {
  it('기준 월·금리·차이', async () => {
    const { monthLabel, fmtTipRate, rateDiff } = await import('../src/lib/tips');
    expect(monthLabel('2026-11-01')).toBe('2026년 11월 기준');
    expect(fmtTipRate('3.8')).toBe('3.80%');
    expect(fmtTipRate(null)).toBeNull();
    expect(rateDiff(3.85, '4.25')).toBe('−0.40%p');
    expect(rateDiff(4.5, 4.1)).toBe('+0.40%p');
    expect(rateDiff(4.1, 4.1)).toBeNull();
    expect(rateDiff(4.1, null)).toBeNull();
  });
  it('정렬과 구조화 데이터', async () => {
    const { sortTips, topTips, tipLd } = await import('../src/lib/tips');
    const base = { kind: 'refi', product: 'mortgage', base_month: '2026-11-01', tags: ['refi'], title: 't', one_liner: 'o', body: 'b',
      institution: null, rate_got: null, rate_before: null, summary: null, is_operator: false, created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z', author: { nickname: '입주민1' } };
    const a = { ...base, id: 1, empathy_count: 5, published_at: '2026-12-02T00:00:00Z' };
    const b = { ...base, id: 2, empathy_count: 1, published_at: '2026-12-03T00:00:00Z' };
    expect(sortTips([a, b]).map((t) => t.id)).toEqual([2, 1]);
    expect(topTips([a, b], 1).map((t) => t.id)).toEqual([1]);
    const ld = tipLd(a, 'https://rate.bankapt.co.kr/tips/1/');
    expect(ld['@type']).toBe('DiscussionForumPosting');
    expect(ld.author.name).toBe('입주민1');
    expect(ld.interactionStatistic.userInteractionCount).toBe(5);
  });
});

describe('글쓰기 도우미', () => {
  it('금융회사 목록에 금리 비교 은행이 모두 있고, DB 길이 안에 든다', async () => {
    const { TIP_INSTITUTIONS, TIP_LIMITS: L } = await import('../src/lib/tips');
    const banks = Object.values(import.meta.glob<string>('/src/data/bank-rates.json', { query: '?raw', import: 'default', eager: true }))[0];
    const names = [...new Set([...banks.matchAll(/"name":\s*"([^"]+)"/g)].map((m) => m[1]))];
    expect(names.length).toBeGreaterThan(10);
    for (const n of names) expect(TIP_INSTITUTIONS as readonly string[]).toContain(n);
    for (const n of TIP_INSTITUTIONS) expect([...n].length).toBeLessThanOrEqual(L.institution.max);
    for (const n of TIP_INSTITUTIONS) expect(findTipBlocked(n)).toEqual([]);
  });
  it('로그인 뒤 이동은 사이트 안으로만', async () => {
    const { safeNext } = await import('../src/lib/tips');
    expect(safeNext('/tips/write/?edit=3')).toBe('/tips/write/?edit=3');
    expect(safeNext('https://evil.example')).toBe('/tips/');
    expect(safeNext('//evil.example')).toBe('/tips/');
    expect(safeNext(String.raw`/\evil`)).toBe('/tips/');
    expect(safeNext(null)).toBe('/tips/');
  });
  it('입력 → DB 칸', async () => {
    const { tipToRow } = await import('../src/lib/tips');
    expect(tipToRow({ ...ok, title: '  앞뒤 공백 제목  ', institution: '' })).toMatchObject({ base_month: '2026-11-01', title: '앞뒤 공백 제목', institution: null, rate_got: 3.85 });
  });
});

describe('검수 화면 (4단계)', () => {
  it('탭은 DB 상태 + 신고', async () => {
    const { ADMIN_TABS } = await import('../src/lib/tips');
    const st = new Set(TIP_STATUSES.map((s) => s.v));
    expect(ADMIN_TABS.filter((t) => t.v !== 'reports' && t.v !== 'worry' && t.v !== 'poll' && t.v !== 'recv').every((t) => st.has(t.v))).toBe(true);
    expect(ADMIN_TABS.length).toBe(TIP_STATUSES.length + 4); // 신고·같은 고민·체감 투표·받은 금리
  });
  it('사유 = 고른 사유 + 덧붙인 말, 200자 넘으면 막음', async () => {
    const { reviewNote, TIP_REVIEW_REASONS } = await import('../src/lib/tips');
    expect(reviewNote(TIP_REVIEW_REASONS[1], ' 본문 끝 번호 ')).toEqual({ note: `${TIP_REVIEW_REASONS[1]} — 본문 끝 번호`, error: null });
    expect(reviewNote('', '직접 쓴 사유').note).toBe('직접 쓴 사유');
    expect(reviewNote('', '  ').note).toBe('');
    expect(reviewNote('', '가'.repeat(201)).error).toMatch(/200자/);
    expect(reviewNote('', '가'.repeat(200)).error).toBeNull();
    for (const r of TIP_REVIEW_REASONS) expect([...r].length).toBeLessThanOrEqual(TIP_LIMITS.note.max);
  });
});

describe('공개 글 지문 (1시간 안 반영)', () => {
  const a = { id: 1, updated_at: '2026-12-13T01:00:00+00:00', summary: null };
  const b = { id: 2, updated_at: '2026-12-13T02:00:00+00:00', summary: '1. 요약' };
  it('순서와 무관, 승인·숨김·요약·내용 수정이면 바뀜', async () => {
    const { tipsStamp } = await import('../src/lib/tipsStamp');
    const s = tipsStamp([a, b]);
    expect(tipsStamp([b, a])).toBe(s);
    expect(tipsStamp([a])).not.toBe(s);                                   // 숨김
    expect(tipsStamp([a, b, { ...a, id: 3 }])).not.toBe(s);               // 승인
    expect(tipsStamp([a, { ...b, summary: '1. 고친 요약' }])).not.toBe(s); // 요약 수정
    expect(tipsStamp([{ ...a, updated_at: '2026-12-13T03:00:00+00:00' }, b])).not.toBe(s);
    expect(tipsStamp([])).toBe('0-811c9dc5');
  });
  it('공감 수는 지문에 안 들어감', async () => {
    const { tipsStamp } = await import('../src/lib/tipsStamp');
    expect(tipsStamp([{ ...a, empathy_count: 9 } as typeof a, b])).toBe(tipsStamp([a, b]));
  });
});

describe('다른 화면에서 꿀팁 연결 (5단계)', async () => {
  const T = await import('../src/lib/tips');
  const { MAIN_NAV, TAB_NAV } = await import('../src/lib/nav');
  const { TOOLS } = await import('../src/lib/tools');
  const banks = Object.values(import.meta.glob<{ products: { key: string; banks: { name: string }[] }[] }>('/src/data/bank-rates.json', { import: 'default', eager: true }))[0];
  const loans = Object.keys(import.meta.glob('/src/content/loans/*.md')).map((f) => f.replace(/^.*\/(.+)\.md$/, '$1'));
  const tip = (o: Partial<import('../src/lib/tips').PublicTip>) => ({ product: 'mortgage', kind: 'refi', tags: ['refi'], institution: 'KB국민은행', ...o }) as import('../src/lib/tips').PublicTip;

  it('조건 맞추기', () => {
    const t = tip({ tags: ['balance', 'one_home'] });
    expect(T.matchTip(t, {})).toBe(true);
    expect(T.matchTip(t, { product: 'mortgage', kind: 'refi', tag: 'balance', inst: 'KB국민은행' })).toBe(true);
    expect(T.matchTip(t, { tag: 'biz' })).toBe(false);
    expect(T.matchTip(t, { inst: '신한은행' })).toBe(false);
  });
  it('목록 주소 만들기·읽기는 서로 맞고, 이상한 값은 버림', () => {
    const m = { product: 'mortgage', inst: 'KB국민은행' };
    const path = T.tipsPath(m);
    expect(path).toBe(`tips/?product=mortgage&inst=${encodeURIComponent('KB국민은행')}`);
    expect(T.readTipMatch(path.slice(path.indexOf('?')))).toEqual(m);
    expect(T.tipsPath({})).toBe('tips/');
    expect(T.readTipMatch('?product=hack&kind=refi&tag=x&inst=<script>')).toEqual({ kind: 'refi' });
    expect(T.matchLabel({ product: 'jeonse', tag: 'balance' })).toBe('전세 · 잔금 관련');
  });
  it("은행 '후기 N'은 2건 이상만, 같은 상품만", () => {
    const xs = [tip({}), tip({}), tip({ institution: '신한은행' }), tip({ product: 'jeonse' }), tip({ institution: null })];
    expect(T.bankTipCounts(xs, 'mortgage')).toEqual({ KB국민은행: 2 });
    expect(T.bankTipCounts(xs, 'jeonse')).toEqual({});
    expect(T.BANK_REVIEW_MIN).toBe(2);
    expect(T.HOME_STRIP_MIN).toBe(3);
  });
  it('연결 표의 화면·값이 실제로 있다', () => {
    for (const [page, m] of Object.entries(T.PAGE_TIP_MATCH)) {
      const [sec, slug] = page.split('/');
      if (sec === 'loans') expect(loans).toContain(slug);
      else expect(TOOLS.map((t) => t.slug)).toContain(slug);
      expect(T.readTipMatch(`?${T.tipsPath(m).split('?')[1]}`)).toEqual(m);
    }
    for (const k of Object.keys(T.RATES_TIP_PRODUCT)) expect(banks.products.map((p) => p.key)).toContain(k);
  });
  it("메뉴: '금리 꿀팁'은 헤더 맨 끝, 하단 탭에는 없음 (금리 비교가 주인공)", () => {
    expect(MAIN_NAV.at(-1)).toEqual({ href: 'tips/', label: '금리 꿀팁' });
    expect(TAB_NAV.some((x) => x.href.startsWith('tips'))).toBe(false);
  });
});

describe('문구·신고 (6단계)', async () => {
  const T = await import('../src/lib/tips');
  it('신고 사유는 DB 한도(2~300자) 안, 안 고르면 막음', () => {
    expect(T.reportReason('', '').error).toMatch(/골라/);
    expect(T.reportReason(T.TIP_REPORT_REASONS[0], ' 상담 유도 ').reason).toBe(`${T.TIP_REPORT_REASONS[0]} — 상담 유도`);
    expect(T.reportReason('', '가'.repeat(301)).error).toMatch(/300자/);
    for (const r of T.TIP_REPORT_REASONS) expect(T.reportReason(r, '').error).toBeNull();
  });
  it('여는 날짜는 비었거나 YYYY-MM-DD', () => {
    expect(T.TIPS_OPEN_DATE === '' || /^\d{4}-\d{2}-\d{2}$/.test(T.TIPS_OPEN_DATE)).toBe(true);
  });
  it('FAQ: 로그인 없이 쓸 수 있다는 답이 꿀팁 쓰기와 어긋나지 않음', () => {
    const faq = Object.values(import.meta.glob<{ items: { q: string; a: string }[] }>('/src/data/faq.json', { import: 'default', eager: true }))[0];
    const a = faq.items.find((i) => i.q === '회원가입을 해야 쓸 수 있나요?')!.a;
    expect(a).toMatch(/꿀팁을 쓰거나/);
    expect(faq.items.filter((i) => i.q.includes('꿀팁')).length).toBeGreaterThanOrEqual(4);
  });
});
