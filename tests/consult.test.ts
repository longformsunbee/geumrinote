import { describe, it, expect, vi } from 'vitest';
import { formatPhone, validate, buildValues, assertAllFilled, submitConsult, consentValue, cleanSummary, ENTRY, FORM_URL, RESEND_MS, type ConsultInput, type Deps } from '../src/lib/consult';

const OK: ConsultInput = { name: '홍길동', phone: '01012345678', product: 'balance', time: '언제든', consent: true, email: 'hong@naver.com', website: '' };
const NOW = new Date(2026, 11, 4, 16, 30);

function deps(last: number | null = null) {
  const send = vi.fn<Deps['send']>(async () => {});
  const markSent = vi.fn();
  return { send, markSent, d: { send, now: () => NOW, lastSent: () => last, markSent } as Deps };
}

describe('휴대폰 형식', () => {
  it('010 + 10~11자리만', () => {
    expect(formatPhone('010-1234-5678')).toBe('010-1234-5678');
    expect(formatPhone('010 123 4567')).toBe('010-123-4567');
    expect(formatPhone('011-1234-5678')).toBeNull();
    expect(formatPhone('0101234')).toBeNull();
    expect(formatPhone('010123456789')).toBeNull();
    expect(formatPhone('')).toBeNull();
  });
});

describe('빈 값이면 전송하지 않는다 (13-1)', () => {
  const bad: [string, Partial<ConsultInput>][] = [
    ['이름 빈 값', { name: '' }],
    ['이름 공백만', { name: '   ' }],
    ['잘못된 휴대폰', { phone: '02-123-4567' }],
    ['상품 미선택', { product: '' }],
    ['없는 상품', { product: 'stock' }],
    ['연락 시간 이상', { time: '새벽' }],
    ['동의 안 함', { consent: false }],
    ['이메일 빈 값', { email: '' }],
    ['이메일 형식 오류', { email: 'hong@naver' }],
  ];
  for (const [label, patch] of bad) {
    it(label, async () => {
      const { send, d } = deps();
      const r = await submitConsult({ ...OK, ...patch }, d);
      expect(r.ok).toBe(false);
      expect(send).not.toHaveBeenCalled();
    });
  }
  it('assertAllFilled는 공백만 있는 값도 빈 값으로 본다', () => {
    expect(assertAllFilled({ name: ' ', phone: '010-1234-5678', product: '잔금대출', time: '언제든', consent: '' })).toEqual(['name', 'consent']);
  });
});

describe('전송', () => {
  it('5개 entry를 모두 채워 formResponse로 보낸다', async () => {
    const { send, markSent, d } = deps();
    const r = await submitConsult({ ...OK, name: '  홍길동 ' }, d);
    expect(r).toEqual({ ok: true, sent: true });
    expect(send).toHaveBeenCalledTimes(1);
    const [url, body] = send.mock.calls[0];
    expect(url).toBe(FORM_URL);
    expect(body.get(ENTRY.name)).toBe('홍길동');
    expect(body.get(ENTRY.phone)).toBe('010-1234-5678');
    expect(body.get(ENTRY.product)).toBe('잔금대출금리 | 이메일 hong@naver.com');
    expect(body.get(ENTRY.time)).toBe('언제든');
    expect(body.get(ENTRY.consent)).toBe('동의함 (2026-12-04 16:30)');
    expect([...body.keys()]).toHaveLength(5);
    expect(markSent).toHaveBeenCalledWith(NOW.getTime());
  });
  it('숨김 칸(website)이 채워지면 보내지 않는다', async () => {
    const { send, d } = deps();
    expect(await submitConsult({ ...OK, website: 'http://spam' }, d)).toEqual({ ok: true, sent: false });
    expect(send).not.toHaveBeenCalled();
  });
  it('1분 안에 다시 보내면 막는다', async () => {
    const { send, d } = deps(NOW.getTime() - 20_000);
    const r = await submitConsult(OK, d);
    expect(r).toEqual({ ok: false, reason: 'tooSoon', waitSec: 40 });
    expect(send).not.toHaveBeenCalled();
    const ok = deps(NOW.getTime() - RESEND_MS);
    expect((await submitConsult(OK, ok.d)).ok).toBe(true);
  });
  it('요약 함께 보내기: 켰을 때만 상품 뒤에 붙인다', () => {
    expect(buildValues({ ...OK, summary: '잔금 | 5억원 | D-47' }, NOW).product).toBe('잔금대출금리 | 이메일 hong@naver.com');
    expect(buildValues({ ...OK, summary: '잔금 | 5억원 | D-47', attachSummary: true }, NOW).product).toBe('잔금대출금리 | 이메일 hong@naver.com | 잔금 | 5억원 | D-47');
  });
  it('결과자료 링크: 우리 결과 화면 주소만, 요약 보내기를 켰을 때만 붙인다', () => {
    const link = 'https://rate.bankapt.co.kr/check/result/?p=buy&addr=%ED%95%B4+%EC%9A%B0&view=report';
    expect(buildValues({ ...OK, summary: '잔금', attachSummary: true, report: link }, NOW).product).toBe(`잔금대출금리 | 이메일 hong@naver.com | 잔금 | 결과자료 ${link}`);
    expect(buildValues({ ...OK, summary: '잔금', report: link }, NOW).product).not.toContain('결과자료');
    expect(buildValues({ ...OK, summary: '잔금', attachSummary: true, report: 'https://evil.example/check/result/?a=1' }, NOW).product).not.toContain('결과자료');
  });
  it('요약 정리: 제어문자 제거·80자 제한', () => {
    expect(cleanSummary('a\n\tb')).toBe('a b');
    expect(cleanSummary('가'.repeat(100))).toHaveLength(80);
  });
  it('네트워크 오류는 실패로 알리고 재전송 기록을 남기지 않는다', async () => {
    const markSent = vi.fn();
    const r = await submitConsult(OK, { send: async () => { throw new Error('x'); }, now: () => NOW, lastSent: () => null, markSent });
    expect(r.ok).toBe(false);
    expect(markSent).not.toHaveBeenCalled();
  });
  it('동의 값 형식', () => expect(consentValue(new Date(2027, 0, 5, 9, 3))).toBe('동의함 (2027-01-05 09:03)'));
  it('validate 정상 값은 오류 없음', () => expect(validate(OK)).toEqual({}));
});

import { isEmail, LEAD_SUMMARY_MAX } from '../src/lib/consult';
describe('중도금 신청서 이메일', () => {
  it('이메일 형식 검사', () => {
    expect(isEmail('name@company.co.kr')).toBe(true);
    expect(isEmail(' a.b@naver.com ')).toBe(true);
    expect(isEmail('name@company')).toBe(false);
    expect(isEmail('name company@x.com')).toBe(false);
  });
  it('신청서 요약은 300자까지 보낸다', () => { expect(LEAD_SUMMARY_MAX).toBe(300); });
});
