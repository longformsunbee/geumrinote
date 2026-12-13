// '같이 기다려요' 자동 소식 만들기·묶기 (scripts/lib/push-events.mjs)
import { describe, it, expect } from 'vitest';
import { computeEvents, matchTargets, pickFor, bundle, outboxMessage, REGION_CODE } from '../scripts/lib/push-events.mjs';
import { PUSH_REGIONS } from '../src/lib/push';
import indicators from '../src/data/indicators.json';
import bankRates from '../src/data/bank-rates.json';
import redev from '../src/data/redevelopment.json';
import redevNational from '../src/data/redevelopment-national.json';
import applyWeek from '../src/data/apply-week.json';

const ind = (base: number, cofixNew: number) => ({ items: [
  { id: 'base', value: base, label: '1.15 결정' }, { id: 'cofix_new', value: cofixNew },
  { id: 'cofix_balance', value: 3.26 }, { id: 'cofix_new_balance', value: 2.93 },
] });
const data = (over: Record<string, unknown> = {}) => ({ indicators: ind(3.25, 3.62), bankRates: { disclosedAt: '2026-11', products: [] }, applyComplexes: [], redevProjects: [], ...over });

describe('자동 소식 만들기', () => {
  it('처음에는 기록만 하고 아무것도 보내지 않는다(실제 자료로)', () => {
    const r = computeEvents({}, {
      indicators, bankRates,
      applyComplexes: applyWeek.complexes, redevProjects: [...redev.projects, ...redevNational.projects],
    });
    expect(r.events).toEqual([]);
    expect(r.bankChanged).toBe(false);
    expect(r.next.base).toBe(3.25);
    expect(Object.keys(r.next.redevStage ?? {}).length).toBeGreaterThan(1000);
    // 같은 자료로 다시 돌려도 소식이 없다
    expect(computeEvents(r.next, { indicators, bankRates, applyComplexes: applyWeek.complexes, redevProjects: [...redev.projects, ...redevNational.projects] }).events).toEqual([]);
  });
  it('기준금리는 내려갔을 때만 알린다', () => {
    expect(computeEvents({ base: 3.0 }, data()).events).toEqual([]); // 올라감
    const e = computeEvents({ base: 3.5 }, data()).events;
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ topic: 'base', title: '한국은행 기준금리 인하: 3.50% → 3.25%' });
  });
  it('코픽스는 하나라도 내려가면 한 통', () => {
    const st = { cofix: { cofix_new: 3.7, cofix_balance: 3.26, cofix_new_balance: 2.93 } };
    const e = computeEvents(st, data()).events;
    expect(e).toHaveLength(1);
    expect(e[0].title).toBe('코픽스 하락: 신규취급액 기준 3.62%');
  });
  it('청약은 처음 보는 단지만, 지역별로 묶는다', () => {
    const complexes = [
      { id: 'a', name: '인천 A단지(1블록)', sido: 'incheon' }, { id: 'b', name: '인천 B', sido: 'incheon' },
      { id: 'c', name: '인천 C', sido: 'incheon' }, { id: 'd', name: '서울 D', sido: 'seoul' },
    ];
    const e = computeEvents({ applySeen: ['d'] }, data({ applyComplexes: complexes })).events;
    expect(e).toEqual([{ topic: 'apply', region: 'incheon', title: '인천 새 청약 3곳', body: '인천 A단지, 인천 B 외 1곳', url: '/apply/' }]);
  });
  it('정비사업은 단계가 바뀐 곳만, 지역별로 묶는다', () => {
    const projects = [
      { id: 'p1', sido: '서울', name: '개포주공6,7단지아파트 재건축정비사업조합', stage: '관리처분인가' },
      { id: 'p2', sido: '부산', name: '부산 X 재개발', stage: '조합설립인가' },
    ];
    const e = computeEvents({ redevStage: { p1: '사업시행인가', p2: '조합설립인가' } }, data({ redevProjects: projects })).events;
    expect(e).toEqual([{ topic: 'redev', region: 'seoul', title: '서울 재건축·재개발 1곳 다음 단계로', body: '개포주공6,7단지(관리처분인가)', url: '/redev/' }]);
  });
  it('지역 이름표가 화면 지역 목록과 같다', () => {
    expect(Object.values(REGION_CODE)).toEqual(PUSH_REGIONS.map((r) => r.v));
    expect(Object.keys(REGION_CODE)).toEqual(PUSH_REGIONS.map((r) => r.label));
  });
});

describe('목표 금리', () => {
  const br = { disclosedAt: '2026-12', products: [{ key: 'mortgage', banks: [{ name: '우리은행', rates: { avg: 4.1 } }] }] };
  it('평균이 목표 이하면 한 번만 알린다', () => {
    const t = [{ product: 'mortgage', bank: '우리은행', rate: 4.2 }, { product: 'mortgage', bank: '우리은행', rate: 4.0 }];
    const m = matchTargets(t, br);
    expect(m.hits).toHaveLength(1);
    expect(m.hits[0].title).toBe('우리은행 주담대 평균 4.10%: 목표 4.20% 도달');
    expect(m.targets[0].hit).toBe('2026-12');
    expect(matchTargets(m.targets, br).hits).toEqual([]);
  });
  it('공시가 새 달로 바뀐 날에만 검사한다', () => {
    expect(computeEvents({ bankDisclosed: '2026-11' }, data({ bankRates: br })).bankChanged).toBe(true);
    expect(computeEvents({ bankDisclosed: '2026-12' }, data({ bankRates: br })).bankChanged).toBe(false);
  });
});

describe('사람마다 고르고 묶기', () => {
  const events = [
    { topic: 'base', title: '기준금리 인하', body: '', url: '/rates/indicators/' },
    { topic: 'apply', region: 'incheon', title: '인천 새 청약 2곳', body: '', url: '/apply/' },
    { topic: 'apply', region: 'seoul', title: '서울 새 청약 1곳', body: '', url: '/apply/' },
  ];
  it('고른 종류·지역만 받는다', () => {
    expect(pickFor({ topics: ['apply'], regions: ['incheon'] }, events).map((e: { title: string }) => e.title)).toEqual(['인천 새 청약 2곳']);
    expect(pickFor({ topics: ['base'], regions: [] }, events)).toHaveLength(1);
  });
  it('하나면 그대로, 여럿이면 한 통으로 묶어 최근 소식 화면으로', () => {
    expect(bundle([])).toBeNull();
    expect(bundle(events.slice(0, 1))).toEqual({ title: '기준금리 인하', body: '', url: '/rates/indicators/' });
    expect(bundle(events)).toMatchObject({ title: '금리공감 알림 3건', url: '/alerts/' });
  });
  it('특판은 금융기관 특판상품 알림으로, 안내장 보기 주소로 보낸다', () => {
    expect(outboxMessage({ id: 'u1', kind: 'special', title: '12개월 정기예금', institution: 'CU신협' }))
      .toEqual({ topic: 'special', title: '금융기관 특판상품 알림', body: '[CU신협] 12개월 정기예금', url: '/alerts/special/?id=u1' });
  });
});
