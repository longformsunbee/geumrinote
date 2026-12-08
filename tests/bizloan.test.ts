import { describe, it, expect } from 'vitest';
import { pzRegion, partnerLimits, interestOnly, PRIORITY } from '../src/lib/bizloan';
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
