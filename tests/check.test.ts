import { describe, it, expect } from 'vitest';
import { zoneOf, zoneText, flow, parseAnswers, isComplete, missing, toQuery, judgePolicy, policyCondOf, buyLimits, wantDsr, elapsedMonths, rateRows, avgStats, refiFor, ggOfSgg, ownLimits, jeonseLimit, QUESTIONS, type Answers } from '../src/lib/check';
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

describe('아파트 단지 고르기 (2026-12-17)', () => {
  const PICK: Answers = { p: 'buy', ht: 'apt', sido: 'gyeonggi', cx: '7bd5d7e064', ty: '108㎡-2', cxn: '테스트단지', gg: 'dongtan', price: '900000000', kb: '880000000' };
  it('단지를 고르면 단지·타입이 흐름에 들어가고 KB시세·경기 시·구는 자동 질문이 된다', () => {
    const qs = flow(PICK);
    expect(qs.map((q) => q.id).slice(0, 8)).toEqual(['p', 'ht', 'sido', 'cx', 'ty', 'cxn', 'gg', 'price']);
    expect(qs.find((q) => q.id === 'kb')!.auto!(PICK)).toBe(true);
    expect(qs.find((q) => q.id === 'gg')!.auto!(PICK)).toBe(true);
    const a = parseAnswers(new URLSearchParams(toQuery(PICK)));
    expect(a.cx).toBe('7bd5d7e064');
    expect(a.ty).toBe('108㎡-2');
    expect(a.kb).toBeUndefined();   // 시세는 주소에 넣지 않고 결과 화면이 다시 불러온다
    expect(a.zone).toBe('reg');
  });
  it('단지 없음을 고르면 단지 질문만 남고 KB시세를 직접 묻는다', () => {
    const a = parseAnswers({ p: 'buy', ht: 'apt', sido: 'seoul', cx: 'none', ty: 'x', cxn: 'y' });
    expect(a.ty).toBeUndefined();
    expect(a.cxn).toBeUndefined();
    expect(flow(a).find((q) => q.id === 'kb')!.auto!(a)).toBe(false);
  });
  it('단지 선택 이전에 만든 결과 링크(KB시세 직접 입력)는 그대로 완료로 본다', () => {
    const a = parseAnswers(new URLSearchParams('p=buy&ht=apt&sido=seoul&price=1400000000&kb=1395000000&date=2027-01-28&hold=cond&job=emp&inc=150000000&joint=n&debt=1500000&need=500000000&yrs=30&m=eq&pol=n'));
    expect(isComplete(a)).toBe(true);
  });
  it('매매가 아닌 목적은 단지를 고르면 주택 가격을 묻지 않는다 (자동)', () => {
    for (const p of ['refi', 'living']) {
      const a: Answers = { p, ht: 'apt', sido: 'busan', cx: 'abcdef1234', ty: '84㎡', cxn: '테스트', price: '500000000' };
      expect(flow(a).find((q) => q.id === 'price')!.auto!(a)).toBe(true);
    }
    const b: Answers = { p: 'biz', biz: 'ind', age: 'gt3', col: 'house', ht: 'apt', sido: 'busan', cx: 'abcdef1234', ty: '84㎡', cxn: '테스트', price: '500000000' };
    expect(flow(b).map((q) => q.id)).toContain('cx');
    expect(flow(b).find((q) => q.id === 'price')!.auto!(b)).toBe(true);
    expect(flow({ ...b, p: 'buy' }).find((q) => q.id === 'price')!.auto!({ ...b, p: 'buy' })).toBe(false);
  });
  it('단지 고르기 이전의 갈아타기 결과 링크도 완료로 본다', () => {
    const a = parseAnswers(new URLSearchParams('p=refi&bal=250000000&rate=5.6&rem=25&rm=eq&ld=2025-10-01&fee=1.2&ex=none&price=600000000&inc=70000000'));
    expect(isComplete(a)).toBe(true);
  });
  it('아파트가 아니면 단지를 묻지 않는다', () => {
    expect(flow({ p: 'buy', ht: 'villa', sido: 'seoul' }).some((q) => q.id === 'cx')).toBe(false);
  });
  it('단지 시·군·구로 경기 규제지역을 정한다', () => {
    expect(ggOfSgg('성남시 분당구')).toBe('seongnam');
    expect(ggOfSgg('과천시')).toBe('gwacheon');
    expect(ggOfSgg('화성시 동탄구')).toBe('dongtan');
    expect(ggOfSgg('화성시')).toBe('other');
    expect(ggOfSgg('수원시 권선구')).toBe('other');
  });
});

describe('갈아타기·생활자금 최종 한도 (2026-12-17)', () => {
  const reg = regJson as unknown as Regulation;
  const today = '2026-12-17';
  it('생활자금: 기존 담보대출을 빼고, 주택가격별 한도는 적용하지 않는다', () => {
    const a = parseAnswers({ p: 'living', ht: 'apt', sido: 'busan', price: '500000000', mbal: '50000000', own: 'one', inc: '60000000', debt: '0', amt: '50000000' });
    const [c] = ownLimits(reg, a, 5, today)!;
    expect(c.ok).toBe(true);
    expect(c.cap).toBeNull();
    expect(c.byLtv).toBe(500000000 * c.ltv! / 100 - 50000000);
    expect(c.limit).toBe(Math.min(c.byLtv, c.byDsr));
  });
  it('갈아타기: 서울 20억 초과 집은 주택가격별 한도가 걸린다', () => {
    const a = parseAnswers({ p: 'refi', ht: 'apt', sido: 'seoul', bal: '400000000', rate: '5.2', rem: '27', rm: 'eq', ld: '2025-03-10', fee: '1.2', ex: 'none', price: '2575000000', own: 'one', inc: '300000000', odebt: '0' });
    expect(isComplete(a)).toBe(true);
    const [c] = ownLimits(reg, a, 5, today)!;
    expect(c.cap).not.toBeNull();
    expect(c.limit).toBeLessThanOrEqual(c.cap!);
  });
  it('금리 유형: 주기형은 스트레스 금리를 덜 더해 DSR 한도가 커지고, 답이 없으면 변동형과 같다', () => {
    const q = { p: 'living', ht: 'apt', sido: 'incheon', price: '900000000', mbal: '0', own: 'one', inc: '60000000', debt: '0', amt: '50000000' };
    const one = (rt?: string) => ownLimits(reg, parseAnswers(rt ? { ...q, rt } : q), 5, today)![0];
    expect(isComplete(parseAnswers(q))).toBe(true);
    expect([one().stress, one('var').stress, one('unk').stress]).toEqual([3, 3, 3]);
    expect([one('mix5').stress, one('cyc5').stress, one('fix').stress]).toEqual([2.4, 1.2, 0]);
    expect(one('cyc5').byDsr).toBeGreaterThan(one('var').byDsr);
    expect(parseAnswers({ ...q, rt: 'zzz' }).rt).toBeUndefined();
  });
  it('매매 한도도 금리 유형을 반영하고 주소에 남는다', () => {
    const a = parseAnswers({ p: 'buy', ht: 'apt', sido: 'busan', price: '900000000', kb: 'unk', date: 'none', hold: 'none', first: 'n', job: 'emp', inc: '60000000', joint: 'n', debt: '12750000', rt: 'cyc5', need: '300000000', yrs: '30', m: 'eq', pol: 'n' });
    expect(isComplete(a)).toBe(true);
    expect(toQuery(a)).toContain('rt=cyc5');
    const [c] = buyLimits(reg, a, 5, today);
    expect(c.result.ok && c.result.stress).toBe(0.225);
    if (c.result.ok) expect(wantDsr(a, c.result.byDsr, 5, c.result.stress, 30)).toBeCloseTo(40, 6);
  });
  it('규제지역 2채 이상은 확인 중', () => {
    const a = parseAnswers({ p: 'living', ht: 'apt', sido: 'seoul', price: '900000000', mbal: '0', own: 'multi', inc: '60000000', debt: '0', amt: '50000000' });
    expect(ownLimits(reg, a, 5, today)![0].ok).toBe(false);
  });
  it('보유 주택 수가 없는 예전 링크는 한도를 계산하지 않는다', () => {
    const a = parseAnswers({ p: 'living', ht: 'apt', sido: 'busan', zone: 'non', price: '500000000', mbal: '0', inc: '60000000', debt: '0', amt: '50000000' });
    expect(isComplete(a)).toBe(true);
    expect(ownLimits(reg, a, 5, today)).toBeNull();
  });
});

describe('전세 한도 (2026-12-17)', () => {
  it('보증금의 80%', () => {
    expect(jeonseLimit({ p: 'jeonse', dep: '250000000' })).toBe(200000000);
    expect(jeonseLimit({ p: 'buy', dep: '250000000' })).toBeNull();
  });
});

describe('주소에 자동 시세를 넣지 않는다 (2026-12-17)', () => {
  it('매매는 kb 빼고 매입가격은 남김, 그 밖은 price 뺌', () => {
    const buy = toQuery({ p: 'buy', ht: 'apt', sido: 'seoul', cx: '24452feff6', ty: '108㎡', cxn: '헬리오시티', price: '2000000000', kb: '2350000000' });
    expect(buy).toContain('price=2000000000');
    expect(buy).not.toContain('kb=');
    const living = toQuery({ p: 'living', ht: 'apt', sido: 'busan', cx: '569bc1ecc9', ty: '76㎡', cxn: '센텀', price: '250000000' });
    expect(living).not.toContain('price=');
    const manual = toQuery({ p: 'living', ht: 'apt', sido: 'busan', cx: 'none', price: '250000000' });
    expect(manual).toContain('price=250000000');
  });
});

describe('사업자금 세부 지역 자동 (2026-12-17)', () => {
  it('단지 주소로 최우선변제금 지역을 정하고, 애매하면 묻는다', async () => {
    const { pzOfAddr } = await import('../src/lib/bizloan');
    expect(pzOfAddr('incheon', '연수구', '연수구 송도동 23-1')).toBe('metro');
    expect(pzOfAddr('incheon', '연수구', '연수구 연수동 600')).toBe('dense');
    expect(pzOfAddr('incheon', '검단구', '검단구 마전동 1')).toBe('metro');
    expect(pzOfAddr('incheon', '서해구', '서해구 청라동 155-12')).toBe('metro');
    expect(pzOfAddr('incheon', '서해구', '서해구 경서동 1')).toBeNull();
    expect(pzOfAddr('incheon', '강화군', '강화군 선원면 창리 619')).toBe('other');
    expect(pzOfAddr('gyeonggi', '수원시 영통구', '수원시 영통구 매탄동 1')).toBe('dense');
    expect(pzOfAddr('gyeonggi', '화성시 동탄구', '화성시 동탄구 오산동 1')).toBe('dense');
    expect(pzOfAddr('gyeonggi', '평택시', '평택시 비전동 1')).toBe('metro');
    expect(pzOfAddr('gyeonggi', '가평군', '가평군 가평읍 읍내리 299-3')).toBe('other');
    expect(pzOfAddr('gyeonggi', '남양주시', '남양주시 호평동 1')).toBe('dense');
    expect(pzOfAddr('gyeonggi', '남양주시', '남양주시 별내동 1')).toBe('other');
    expect(pzOfAddr('gyeonggi', '남양주시', '남양주시 다산동 1')).toBeNull();
    expect(pzOfAddr('gyeonggi', '시흥시', '시흥시 정왕동 1')).toBeNull();
    expect(pzOfAddr('gyeonggi', '시흥시', '시흥시 목감동 1')).toBe('dense');
  });
});

describe('갈아타기 만기일시상환', () => {
  it('상환 방식 선택지에 만기일시상환이 있고, 남은 기간 질문이 만기 기준으로 바뀐다', () => {
    expect(QUESTIONS.rm.options!.map((o) => o.v)).toContain('bl');
    expect(QUESTIONS.rem.titleBy!({ rm: 'bl' } as never)).toContain('만기까지');
  });
  it('만기일시면 매달 이자 차이로 계산한다', () => {
    const r = refiFor({ p: 'refi', bal: '300000000', rate: '6', rem: '2', rm: 'bl', ld: '2023-01-01', fee: '1.2', ex: 'none' }, 4.8, '2026-12-19');
    expect(Math.round(r.monthlySave)).toBe(300000);
    expect(r.fee).toBe(0);
    expect(Math.round(r.interestSave)).toBe(7200000);
  });
});
