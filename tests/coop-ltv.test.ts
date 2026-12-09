import { describe, it, expect } from 'vitest';
import { tableRatio, auctionPick, itemOf, limitAt, ITEM_ROW } from '../src/lib/coop-ltv';
import { sgg, sggOptions } from '../src/lib/sgg';
import { OTHER_DETAILS } from '../src/lib/bizloan';
import table from '../src/data/coop-ltv.json';
import { parseAnswers, missing } from '../src/lib/check';

describe('기관 기준표', () => {
  it('세부 품목 22개가 모두 기준표 행에 대응', () => {
    const items = [...Object.values(OTHER_DETAILS).flat().map((d) => d.v), 'lodging', 'kic'];
    expect(items.length).toBe(22);
    expect(new Set(items.map((i) => ITEM_ROW[i])).size).toBe(22);
  });
  it('모든 칸이 50~80% 5단위, 행 22개', () => {
    for (const cols of Object.values(table.regions)) for (const v of Object.values(cols)) {
      expect(v.length).toBe(22);
      for (const n of v) expect(n >= 50 && n <= 80 && n % 5 === 0).toBe(true);
    }
  });
  it('서울 25개 구, 인천·광주·대전·울산 구·군, 도는 시·군 지역', () => {
    expect(Object.keys(table.regions.seoul).length).toBe(25);
    expect(Object.keys(table.regions.incheon).length).toBe(10);
    expect(Object.keys(table.regions.gyeonggi).sort()).toEqual(['gun', 'si']);
    expect(Object.keys(table.regions.jeju)).toEqual(['all']);
  });
  it('시·군·구 선택지의 서울·인천 구는 모두 기준표에 있음', () => {
    for (const sido of ['seoul', 'incheon', 'gwangju', 'daejeon', 'ulsan']) {
      for (const o of sggOptions(sido)) expect(tableRatio(sido, o.v, 'ot-biz')?.assumed, `${sido} ${o.v}`).toBe(false);
    }
  });
  it('도는 시/군 이름으로 시지역·군지역 칸을 쓴다', () => {
    const si = tableRatio('gyeonggi', '수원시', 'ld-forest')!;
    const gun = tableRatio('gyeonggi', '가평군', 'ld-forest')!;
    expect(si.ratio).toBe(table.regions.gyeonggi.si[20]);
    expect(gun.ratio).toBe(table.regions.gyeonggi.gun[20]);
  });
  it('시·군·구를 모르면 그 시·도의 가장 낮은 비율, 기준표 없는 지역·품목은 null', () => {
    const r = tableRatio('seoul', 'unk', 'ld-forest')!;
    expect(r.assumed).toBe(true);
    expect(r.ratio).toBe(Math.min(...Object.values(table.regions.seoul).map((c) => c[20])));
    expect(tableRatio('busan', '해운대구', 'ot-biz')).toBeNull();
    expect(tableRatio('seoul', '강남구', '')).toBeNull();
  });
  it('itemOf: 숙박시설·지식산업센터는 종류 그대로', () => {
    expect(itemOf('lodging')).toBe('lodging');
    expect(itemOf('kic', 'x')).toBe('kic');
    expect(itemOf('land', 'ld-forest')).toBe('ld-forest');
  });
});

describe('경락률로 정하는 담보비율', () => {
  it('세부 분류 → 시·도 → 상위 분류 순서, 매각 20건 이상만', () => {
    const p = auctionPick('seoul', '강남구', 'ot-biz', '서울')!;
    expect(p).not.toBeNull();
    expect(p.sold).toBeGreaterThanOrEqual(20);
    expect([60, 70, 80]).toContain(p.ratio);
    expect(['officetel', 'commercial']).toContain(p.cat);
  });
  it('임야는 임야·토지 통계만 쓴다', () => {
    const p = auctionPick('gyeonggi', '양평군', 'ld-forest', '경기')!;
    expect(['forest', 'land']).toContain(p.cat);
  });
  it('자료 시·군·구 200곳 이상', () => {
    expect(Object.values(sgg.regions).reduce((t, r) => t + Object.keys(r).length, 0)).toBeGreaterThan(200);
  });
  it('limitAt: 만원 단위 내림, 음수 없음', () => {
    expect(limitAt({ basis: 123_456_789, ratio: 70, existing: 0, deduct: 0 }).gross).toBe(86_410_000);
    expect(limitAt({ basis: 100_000_000, ratio: 60, existing: 70_000_000, deduct: 0 }).available).toBe(0);
  });
});

describe('세부 품목·시·군·구 질문', () => {
  const base = { p: 'biz', biz: 'ind', age: '1to3', col: 'other', ct: 'land', cd: 'ld-forest', sido: 'gyeonggi', sgg: '양평군', czg: 'other', addr: '양평군 양평읍', mv: '300000000', ap: 'none', mbal: '0', amt: '100000000', use: 'op' };
  it('완성된 답', () => {
    expect(missing(parseAnswers(base)).map((q) => q.id)).toEqual([]);
  });
  it('종류를 바꾸면 다른 종류의 세부 품목은 버림', () => {
    const a = parseAnswers({ ...base, ct: 'store' });
    expect(a.cd).toBeUndefined();
    expect(missing(a).map((q) => q.id)).toContain('cd');
  });
  it('시·도를 바꾸면 다른 시·도의 시·군·구는 버림', () => {
    const a = parseAnswers({ ...base, sido: 'seoul' });
    expect(a.sgg).toBeUndefined();
  });
});
