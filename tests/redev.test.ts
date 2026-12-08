import { describe, it, expect } from 'vitest';
import { redev, phaseOf, shortName, normR, SIDO_ORDER } from '../src/lib/redev';
import { LEAD_PRODUCTS, isLead } from '../src/lib/consult';

const none = { union: null, permit: null, builderPick: null, mgmt: null, lenderPick: null, relocation: null, construction: null, completion: null };
describe('재건축·재개발 구역 목록', () => {
  it('구역마다 id·이름·시도가 있고 id가 겹치지 않는다', () => {
    expect(redev.projects.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    for (const p of redev.projects) {
      expect(p.id).toMatch(/^[가-힣]+-[A-Za-z0-9_-]+$/);
      expect(SIDO_ORDER).toContain(p.sido);
      expect(p.name.length).toBeGreaterThan(0);
      expect(ids.has(p.id)).toBe(false); ids.add(p.id);
      for (const d of Object.values(p.dates)) if (d) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it('수도권은 추적표, 그 밖의 지역은 전국 통합 데이터', () => {
    expect(redev.capital.projects.every((p) => ['서울', '경기', '인천'].includes(p.sido))).toBe(true);
    expect(redev.national.projects.length).toBeGreaterThan(0);
    expect(redev.national.projects.some((p) => ['서울', '경기', '인천'].includes(p.sido))).toBe(false);
  });
  it('공개 목록에 조합 연락처가 없다', () => {
    for (const p of redev.projects) expect(Object.keys(p)).not.toContain('phone');
    expect(JSON.stringify(redev)).not.toMatch(/0\d{1,2}-\d{3,4}-\d{4}/);
  });
  it('단계 이름 → 금융 단계', () => {
    const ph = (stage: string) => phaseOf({ stage, dates: none });
    expect(ph('조합설립인가')).toBe('early');
    expect(ph('사업시행인가')).toBe('permit');
    expect(ph('관리처분인가')).toBe('move');
    expect(ph('철거')).toBe('move');
    expect(ph('착공')).toBe('build');
    expect(ph('조합원 동 호수 추첨, 일반분양')).toBe('build');
    expect(ph('부분준공인가')).toBe('done');
    expect(ph('사업시행자지정')).toBe('early');
    expect(ph('정비구역지정')).toBe('early');
    expect(ph('추진위구성')).toBe('early');
    expect(phaseOf({ stage: null, dates: { ...none, construction: '2024-01-01' } })).toBe('build');
  });
  it('표시용 이름과 검색어', () => {
    expect(shortName('개포1동주공아파트 주택재건축정비사업조합')).toBe('개포1동주공아파트 주택재건축');
    expect(shortName('고양 Ⅰ-1구역')).toBe('고양 Ⅰ-1구역');
    expect(normR('노량진 1구역(재개발)')).toBe('노량진1구역재개발');
  });
  it('신청서 상품 코드가 등록돼 있다', () => {
    for (const v of ['redevMember', 'redevBuyer', 'redevUnion']) expect(isLead(v)).toBe(true);
    expect(LEAD_PRODUCTS.length).toBe(5);
  });
});
