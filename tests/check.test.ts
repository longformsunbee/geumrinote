import { describe, it, expect } from 'vitest';
import { zoneOf, zoneText, flow, parseAnswers, isComplete, missing, toQuery, judgePolicy, policyCondOf, buyLimits, elapsedMonths, rateRows, avgStats, refiFor, type Answers } from '../src/lib/check';
import { bankRates } from '../src/lib/data';
import type { Regulation } from '../src/lib/calc';
import regJson from '../src/data/regulation.json';
const reg = regJson as Regulation;

const BUY: Answers = { p: 'buy', ht: 'apt', sido: 'seoul', zone: 'reg', price: '900000000', kb: 'unk', date: '2027-03-31', hold: 'none', first: 'y',
  job: 'emp', inc: '70000000', joint: 'y', debt: '0', need: 'max', yrs: '30', m: 'eq', pol: 'y', mar: 'y', birth: 'n', kids: '0' };

describe('질문 흐름', () => {
  it('목적이 없으면 목적 질문만', () => expect(flow({}).map((q) => q.id)).toEqual(['p']));
  it('목적 5개 모두 끝까지 채우면 완료', () => {
    const full: Record<string, Answers> = {
      buy: BUY,
      refi: { p: 'refi', bal: '250000000', rate: '5.6', rem: '25', rm: 'eq', ld: '2025-10-01', fee: '1.2', ex: 'none', price: '600000000', inc: '70000000' },
      living: { p: 'living', ht: 'apt', sido: 'busan', zone: 'non', price: '500000000', mbal: '0', inc: '60000000', debt: '0', amt: '50000000' },
      biz: { p: 'biz', biz: 'ind', age: 'gt3', col: 'house', sido: 'incheon', pzi: 'dense', zone: 'non', price: '700000000', mbal: '100000000', rank: 'senior', amt: '100000000', use: 'op' },
      bizOther: { p: 'biz', biz: 'corp', age: '1to3', col: 'other', ct: 'store', cd: 'st-etc', reg: 'unit', sido: 'gyeonggi', sgg: '용인시', czg: 'metro', addr: '용인시 수지구 풍덕천동',
        mv: '800000000', ap: 'none', mbal: '0', amt: '300000000', use: 'fac' },
      jeonse: { p: 'jeonse', dep: '250000000', sido: 'daejeon', nh: 'y', inc: '45000000', joint: 'y', amt: '150000000', mar: 'n', birth: 'n', kids: '0' },
    };
    for (const a of Object.values(full)) {
      expect(missing(a).map((q) => q.id)).toEqual([]);
      expect(isComplete(a)).toBe(true);
      // 쿼리스트링으로 왕복해도 같은 답
      expect(parseAnswers(new URLSearchParams(toQuery(a)))).toEqual(a);
    }
  });
  it('무주택이 아니면 생애최초 질문을 건너뛴다', () => {
    expect(flow({ ...BUY, hold: 'one' }).some((q) => q.id === 'first')).toBe(false);
  });
  it('정책대출 아니오면 혼인·출산 답을 버린다', () => {
    const a = parseAnswers({ ...BUY, pol: 'n' });
    expect(a.mar).toBeUndefined();
    expect(isComplete(a)).toBe(true);
  });
  it('잘못된 값·모르는 키는 버린다', () => {
    const a = parseAnswers(new URLSearchParams('p=buy&ht=castle&price=-5&zone=reg&evil=<script>&date=2027-02-30'));
    expect(a).toEqual({ p: 'buy' });
    expect(isComplete(a)).toBe(false);
  });
});

describe('규제지역 자동 판정 (지역만 고르면)', () => {
  const z = (q: string) => parseAnswers(new URLSearchParams(q)).zone;
  it('서울은 규제지역, 경기 시·구 질문 없음', () => {
    expect(z('p=buy&ht=apt&sido=seoul')).toBe('reg');
    expect(flow({ p: 'buy', ht: 'apt', sido: 'seoul' }).some((q) => q.id === 'gg' || q.id === 'zone')).toBe(false);
  });
  it('경기는 시·구를 물어 규제·비규제를 나눈다', () => {
    expect(flow({ p: 'buy', ht: 'apt', sido: 'gyeonggi' }).some((q) => q.id === 'gg')).toBe(true);
    expect(z('p=buy&ht=apt&sido=gyeonggi')).toBeUndefined();
    expect(z('p=buy&ht=apt&sido=gyeonggi&gg=dongtan')).toBe('reg');
    expect(z('p=buy&ht=apt&sido=gyeonggi&gg=other')).toBe('non');
    expect(z('p=buy&ht=apt&sido=gyeonggi&gg=unk')).toBe('unk');
  });
  it('인천은 비규제 수도권, 그 밖은 지방', () => {
    expect(z('p=living&ht=apt&sido=incheon')).toBe('non');
    expect(zoneText({ sido: 'incheon' })).toContain('비규제 수도권');
    expect(zoneText({ sido: 'busan' })).toContain('지방');
    expect(zoneOf({ sido: 'jeju' })).toBe('non');
  });
  it('주소창의 zone 값은 무시하고 지역으로 다시 정한다', () => {
    expect(z('p=buy&ht=apt&sido=busan&zone=reg')).toBe('non');
  });
});

describe('한도 (잔금·구입)', () => {
  it('서울 규제지역 생애최초 9억 → LTV 70%, 15억 이하 6억 상한, 소득으로 DSR이 정함', () => {
    const [c] = buyLimits(reg, BUY, 4.95, '2026-12-04');
    expect(c.rule.ltv).toBe(70);
    expect(c.result.ok).toBe(true);
    if (c.result.ok) {
      expect(c.result.byLtv).toBe(600_000_000);
      expect(c.result.binding).toBe('DSR');
    }
  });
  it('KB시세를 모르면 주택 가격으로 계산하고 그렇다고 알린다', () => {
    const [c] = buyLimits(reg, BUY, 4.95, '2026-12-04');
    expect(c.col).toEqual({ value: 900_000_000, market: 900_000_000, basis: 'price', kbKnown: false });
  });
  it('KB시세가 매매가보다 낮으면 KB시세 × LTV (지방 비규제 무주택 70%)', () => {
    const a: Answers = { ...BUY, sido: 'busan', zone: 'non', first: 'n', price: '500000000', kb: '450000000', inc: '300000000' };
    const [c] = buyLimits(reg, a, 4.95, '2026-12-04');
    expect(c.col.basis).toBe('kb');
    if (c.result.ok) expect(c.result.byLtv).toBe(315_000_000);
  });
  it('KB시세가 매매가보다 높으면 매매가 기준', () => {
    const a: Answers = { ...BUY, sido: 'busan', zone: 'non', first: 'n', price: '500000000', kb: '550000000', inc: '300000000' };
    const [c] = buyLimits(reg, a, 4.95, '2026-12-04');
    expect(c.col).toMatchObject({ value: 500_000_000, basis: 'price', kbKnown: true });
    if (c.result.ok) expect(c.result.byLtv).toBe(350_000_000);
  });
  it('주택가격별 한도 구간은 KB시세(시가)로 나눈다: 매매 14억, KB 16억 → 15억 초과 구간 4억', () => {
    const a: Answers = { ...BUY, price: '1400000000', kb: '1600000000', inc: '500000000' };
    const [c] = buyLimits(reg, a, 4.95, '2026-12-04');
    expect(c.rule.cap).toBe(400_000_000);
    if (c.result.ok) expect(c.result.byLtv).toBe(400_000_000);
  });
  it('규제지역을 모르면 두 경우를 계산', () => {
    expect(buyLimits(reg, { ...BUY, zone: 'unk' }, 4.95, '2026-12-04').map((c) => c.zone)).toEqual(['reg', 'non']);
  });
});

describe('정책대출 판정', () => {
  it('구입: 무주택·신혼·소득 7천 → 디딤돌 해당(신혼 8.5천), 9억은 디딤돌 6억 초과로 미해당', () => {
    const v = judgePolicy(policyCondOf({ ...BUY, price: '500000000' })!);
    expect(v.find((x) => x.id === 'didimdol')!.verdict).toBe('yes');
    const v2 = judgePolicy(policyCondOf(BUY)!);
    expect(v2.find((x) => x.id === 'didimdol')!.verdict).toBe('no');
  });
  it('자료가 없는 요건은 확인 필요, 출산 아니면 신생아 특례 미해당', () => {
    const v = judgePolicy(policyCondOf(BUY)!);
    expect(v.find((x) => x.id === 'bogeumjari')!.verdict).toBe('check');
    expect(v.find((x) => x.id === 'newborn')!.verdict).toBe('no');
  });
  it('전세: 대전 보증금 2.5억은 지방 2억 초과로 버팀목 미해당, 2억이면 해당', () => {
    const base: Answers = { p: 'jeonse', dep: '250000000', sido: 'daejeon', nh: 'y', inc: '45000000', joint: 'y', amt: '150000000', mar: 'n', birth: 'n', kids: '0' };
    expect(judgePolicy(policyCondOf(base)!).find((x) => x.id === 'beotimmok')!.verdict).toBe('no');
    expect(judgePolicy(policyCondOf({ ...base, dep: '200000000' })!).find((x) => x.id === 'beotimmok')!.verdict).toBe('yes');
  });
  it('갈아타기·생활자금은 판정하지 않음', () => {
    expect(policyCondOf({ p: 'refi' })).toBeNull();
    expect(policyCondOf({ ...BUY, pol: 'n' })).toBeNull();
  });
});

describe('기타', () => {
  it('경과 개월', () => {
    expect(elapsedMonths('2025-10-15', '2026-12-04')).toBe(13);
    expect(elapsedMonths('2025-10-04', '2026-12-04')).toBe(14);
    expect(elapsedMonths('2027-01-01', '2026-12-04')).toBe(0);
  });
  it('공시 금리순: 값 없는 은행은 맨 뒤', () => {
    const p = bankRates.products.find((x) => x.key === 'mortgage')!;
    const rows = rateRows(p, 'avg');
    const vals = rows.map((r) => r.rate);
    const firstNull = vals.indexOf(null);
    if (firstNull >= 0) expect(vals.slice(firstNull).every((v) => v === null)).toBe(true);
    const nums = vals.filter((v): v is number => v !== null);
    expect([...nums].sort((a, b) => a - b)).toEqual(nums);
    expect(avgStats(p)!.low).toBe(nums[0]);
  });
  it('갈아타기 계산은 갈아타기 계산기 기본값과 같은 결과', () => {
    const r = refiFor({ p: 'refi', bal: '250000000', rate: '5.6', rem: '25', rm: 'eq', ld: '2025-10-04', fee: '1.2', ex: 'none' }, 4.86, '2026-12-04');
    // 계산기 기본값(경과 14개월, 기타비용 15만원)에서 기타비용만 0
    expect(r.fee).toBeGreaterThan(0);
    expect(r.cost).toBe(r.fee);
  });
});
