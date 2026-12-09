import { describe, it, expect } from 'vitest';
import { pzRegion, partnerLimits, interestOnly, PRIORITY, subInput, appraisalBasis, unitDeduct, czRegion, otherLimits, COMMERCIAL_PRIORITY } from '../src/lib/bizloan';
import { flow, parseAnswers } from '../src/lib/check';

describe('사업자금 협력 금융사 한도', () => {
  it('서울 개인사업자 시세 35.75억, 기존 대출 없음', () => {
    const r = partnerLimits({ price: 3_575_000_000, existing: 0, biz: 'ind', region: 'seoul' });
    expect(r.map((x) => x.available)).toEqual([2_860_000_000 - 55_000_000, 3_038_750_000 - 55_000_000, 2_860_000_000 - 55_000_000]);
  });
  it('법인은 수협도 80% − 방 1개', () => {
    const r = partnerLimits({ price: 1_000_000_000, existing: 100_000_000, biz: 'corp', region: 'other' });
    expect(r[1].available).toBe(800_000_000 - 25_000_000 - 100_000_000);
  });
  it('기존 대출이 더 크면 0', () => {
    expect(partnerLimits({ price: 100_000_000, existing: 200_000_000, biz: 'ind', region: 'metro' }).every((x) => x.available === 0)).toBe(true);
  });
  it('지역 구분', () => {
    expect(pzRegion('seoul').region).toBe('seoul');
    expect(pzRegion('sejong').region).toBe('dense');
    expect(pzRegion('busan').region).toBe('metro');
    expect(pzRegion('jeju').region).toBe('other');
    expect(pzRegion('gyeonggi', 'metro')).toEqual({ region: 'metro', assumed: false });
    expect(pzRegion('incheon', 'unk')).toEqual({ region: 'dense', assumed: true });
    expect(PRIORITY.dense.amount).toBe(48_000_000);
  });
  it('만기일시상환 이자', () => {
    const x = interestOnly(2_500_000_000, 5.3, 3);
    expect(Math.round(x.monthly)).toBe(11_041_667);
    expect(Math.round(x.total)).toBe(397_500_000);
  });
  it('경기·인천만 세부 지역을 묻는다', () => {
    const ids = (sido: string) => flow({ p: 'biz', biz: 'ind', age: 'gt3', col: 'house', sido }).map((q) => q.id);
    expect(ids('gyeonggi')).toContain('pzg');
    expect(ids('incheon')).toContain('pzi');
    expect(ids('seoul')).not.toContain('pzg');
    expect(parseAnswers({ p: 'biz', biz: 'ind', age: 'gt3', col: 'house', sido: 'seoul', pzg: 'metro' }).pzg).toBeUndefined();
  });
});

describe('후순위 한도', () => {
  it('채권최고액·보증금이 최우선변제금보다 크면 보증금을 뺀다', () => {
    const r = partnerLimits({ price: 1_000_000_000, existing: 0, biz: 'ind', region: 'seoul', sub: { claims: 240_000_000, deposit: 100_000_000 } });
    expect(r[0].available).toBe(800_000_000 - 240_000_000 - 100_000_000);
    expect(r[0].deductLabel).toBe('세입자 보증금');
  });
  it('보증금이 작거나 없으면 최우선변제금 1개', () => {
    const r = partnerLimits({ price: 1_000_000_000, existing: 0, biz: 'ind', region: 'seoul', sub: { claims: 0, deposit: 30_000_000 } });
    expect(r[2].available).toBe(800_000_000 - 55_000_000);
  });
  it('채권최고액을 모르면 잔액의 120%', () => {
    expect(subInput({ ln: '1', cm1: 'unk', mbal: '200000000', ten: 'n' })).toEqual({ claims: 240_000_000, estimated: true, deposit: 0 });
    expect(subInput({ ln: '2', cm1: '120000000', cm2: 'unk', lb2: '50000000', ten: 'y', tdep: '80000000' })).toEqual({ claims: 180_000_000, estimated: true, deposit: 80_000_000 });
  });
  it('질문 흐름: 후순위만 건수·채권최고액·세입자를 묻는다', () => {
    const base = { p: 'biz', biz: 'ind', age: 'gt3', col: 'house', sido: 'seoul', zone: 'non', price: '1000000000', mbal: '200000000' };
    const ids = (x: Record<string, string>) => flow(x).map((q) => q.id);
    expect(ids({ ...base, rank: 'senior' })).not.toContain('ln');
    expect(ids({ ...base, rank: 'sub', ln: '2', cm1: 'unk' })).toEqual(expect.arrayContaining(['ln', 'cm1', 'lb1', 'cm2', 'ten']));
    expect(ids({ ...base, rank: 'sub', ln: '1', cm1: 'unk' })).not.toContain('lb1');
    expect(ids({ ...base, mbal: '0' })).not.toContain('rank');
  });
});

describe('그 밖의 부동산 담보 (감정가 기준)', () => {
  const O = { p: 'biz', biz: 'ind', age: 'gt3', col: 'other' };
  const ids = (x: Record<string, string>) => flow(x).map((q) => q.id);
  it('담보를 고르기 전엔 종류를 묻지 않고, 그 밖의 부동산이면 종류·소재지·시세·감정가를 묻는다', () => {
    expect(ids({ p: 'biz', biz: 'ind', age: 'gt3' })).not.toContain('ct');
    const o = ids({ ...O, ct: 'store', sido: 'seoul' });
    expect(o).toEqual(expect.arrayContaining(['ct', 'reg', 'addr', 'mv', 'ap', 'amt']));
    expect(o).not.toContain('price');
    expect(o).not.toContain('gg');
    expect(o).not.toContain('ten');
  });
  it('기타는 직접 적고, 오피스텔·토지는 등기 형태를 묻지 않는다', () => {
    expect(ids({ ...O, ct: 'etc', sido: 'busan' })).toEqual(expect.arrayContaining(['cte', 'reg']));
    expect(ids({ ...O, ct: 'officetel', sido: 'busan' })).not.toContain('reg');
    expect(ids({ ...O, ct: 'land', sido: 'busan' })).not.toContain('reg');
  });
  it('경기는 상가 최우선변제금 지역(czg), 인천은 pzi를 묻는다', () => {
    expect(ids({ ...O, ct: 'land', sido: 'gyeonggi' })).toContain('czg');
    expect(ids({ ...O, ct: 'land', sido: 'gyeonggi' })).not.toContain('pzg');
    expect(ids({ ...O, ct: 'land', sido: 'incheon' })).toContain('pzi');
  });
  it('주소 같은 글 입력은 2자 이상, 꺾쇠 등은 버린다', () => {
    expect(parseAnswers({ ...O, ct: 'land', sido: 'busan', addr: '해운대구 우동' }).addr).toBe('해운대구 우동');
    expect(parseAnswers({ ...O, ct: 'land', sido: 'busan', addr: '<script>' }).addr).toBeUndefined();
    expect(parseAnswers({ ...O, ct: 'land', sido: 'busan', addr: '가' }).addr).toBeUndefined();
  });
  it('감정가가 없으면 시세의 90%, 있으면 감정가', () => {
    expect(appraisalBasis(800_000_000, 'none')).toEqual({ value: 720_000_000, estimated: true });
    expect(appraisalBasis(800_000_000, '750000000')).toEqual({ value: 750_000_000, estimated: false });
  });
  it('집합건물만 최우선변제금 1개를 뺀다', () => {
    expect(unitDeduct('officetel')).toBe(true);
    expect(unitDeduct('kic')).toBe(true);
    expect(unitDeduct('land')).toBe(false);
    expect(unitDeduct('store', 'whole')).toBe(false);
    expect(unitDeduct('store', 'unit')).toBe(true);
    expect(unitDeduct('lodging', 'unk')).toBe(true);
  });
  it('상가 최우선변제금 지역: 서울 2,200만 · 과밀 1,900만 · 광역시 1,300만 · 그 밖 1,000만', () => {
    expect(COMMERCIAL_PRIORITY[czRegion('seoul').region].amount).toBe(22_000_000);
    expect(czRegion('gyeonggi')).toEqual({ region: 'dense', assumed: true });
    expect(COMMERCIAL_PRIORITY[czRegion('busan').region].amount).toBe(13_000_000);
    expect(COMMERCIAL_PRIORITY[czRegion('sejong').region].amount).toBe(10_000_000);
    expect(czRegion('incheon', 'other')).toEqual({ region: 'other', assumed: false });
  });
  it('한도: 감정가 × 60·70·80% − 기존 대출 − 최우선변제금', () => {
    const r = otherLimits({ basis: 720_000_000, existing: 100_000_000, deduct: 19_000_000 });
    expect(r.map((x) => x.ratio)).toEqual([60, 70, 80]);
    expect(r.map((x) => x.available)).toEqual([432_000_000 - 119_000_000, 504_000_000 - 119_000_000, 576_000_000 - 119_000_000]);
    expect(otherLimits({ basis: 100_000_000, existing: 90_000_000, deduct: 0 })[0].available).toBe(0);
  });
});
