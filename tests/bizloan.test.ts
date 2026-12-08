import { describe, it, expect } from 'vitest';
import { pzRegion, partnerLimits, interestOnly, PRIORITY, subInput } from '../src/lib/bizloan';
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
    const ids = (sido: string) => flow({ p: 'biz', biz: 'ind', age: 'gt3', sido }).map((q) => q.id);
    expect(ids('gyeonggi')).toContain('pzg');
    expect(ids('incheon')).toContain('pzi');
    expect(ids('seoul')).not.toContain('pzg');
    expect(parseAnswers({ p: 'biz', biz: 'ind', age: 'gt3', sido: 'seoul', pzg: 'metro' }).pzg).toBeUndefined();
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
    const base = { p: 'biz', biz: 'ind', age: 'gt3', sido: 'seoul', zone: 'non', price: '1000000000', mbal: '200000000' };
    const ids = (x: Record<string, string>) => flow(x).map((q) => q.id);
    expect(ids({ ...base, rank: 'senior' })).not.toContain('ln');
    expect(ids({ ...base, rank: 'sub', ln: '2', cm1: 'unk' })).toEqual(expect.arrayContaining(['ln', 'cm1', 'lb1', 'cm2', 'ten']));
    expect(ids({ ...base, rank: 'sub', ln: '1', cm1: 'unk' })).not.toContain('lb1');
    expect(ids({ ...base, mbal: '0' })).not.toContain('rank');
  });
});
