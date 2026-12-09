import { describe, it, expect } from 'vitest';
import { sidoOf, sggOf, itemOfJimok, toLand, landBasis, landLenders, cleanQuery, type LandRow } from '../src/lib/land';

const row = (o: Partial<LandRow>): LandRow => ({
  pnu: '4183033022101000000', ldCode: '4183033022', ldCodeNm: '경기도 양평군 양서면 용담리', mnnmSlno: '100', regstrSeCodeNm: '일반',
  lndcgrCodeNm: '임야', lndpclAr: '717', pblntfPclnd: '100300', stdrYear: '2025', stdrMt: '01', prposArea1Nm: '계획관리지역', prposArea2Nm: '지정되지않음',
  roadSideCodeNm: '세로한면(불)', ...o,
});

describe('토지 담보가치', () => {
  it('법정동 코드로 시·도, 주소로 시·군·구를 찾는다', () => {
    expect(sidoOf('4183033022')).toBe('gyeonggi');
    expect(sidoOf('1168010100')).toBe('seoul');
    expect(sidoOf('5113010100')).toBe('gangwon');
    expect(sidoOf('5211110100')).toBe('jeonbuk');
    expect(sggOf('gyeonggi', '경기도 양평군 양서면 용담리')).toBe('양평군');
    expect(sggOf('gyeonggi', '경기도 수원시 장안구 정자동')).toBe('수원시');
    expect(sggOf('seoul', '서울특별시 강남구 역삼동')).toBe('강남구');
    expect(sggOf('sejong', '세종특별자치시 조치원읍')).toBe('세종시');
  });

  it('지목을 기준표 토지 품목으로 바꾼다', () => {
    expect(itemOfJimok('대')).toBe('ld-bare');
    expect(itemOfJimok('잡종지')).toBe('ld-misc');
    for (const j of ['전', '답', '과수원']) expect(itemOfJimok(j)).toBe('ld-farm');
    expect(itemOfJimok('목장용지')).toBe('ld-ranch');
    expect(itemOfJimok('임야')).toBe('ld-forest');
    expect(itemOfJimok('공장용지')).toBe('ld-etc');
  });

  it('가장 최근 해 자료로 면적·공시지가 총액을 계산한다', () => {
    const l = toLand([row({ stdrYear: '2013', pblntfPclnd: '35200' }), row({}), row({ stdrYear: '2024', pblntfPclnd: '95000' })])!;
    expect(l.year).toBe('2025');
    expect(l.price).toBe(100300);
    expect(l.total).toBe(717 * 100300);
    expect(l.address).toBe('경기도 양평군 양서면 용담리 100');
    expect(l.zone).toBe('계획관리지역');
    expect(l.item).toBe('ld-forest');
    expect(l.sgg).toBe('양평군');
    expect(l.pyeong).toBeCloseTo(216.9, 1);
  });

  it('산 번지와 자료 없는 땅', () => {
    expect(toLand([row({ pnu: '4183033022201000000', regstrSeCodeNm: '산' })])!.address).toBe('경기도 양평군 양서면 용담리 산 100');
    expect(toLand([row({ pblntfPclnd: '0' })])).toBeNull();
    expect(toLand([])).toBeNull();
  });

  it('감정가가 없으면 공시지가 총액으로, 있으면 감정가로 계산한다', () => {
    const l = toLand([row({})])!;
    expect(landBasis(l, 0)).toEqual({ value: l.total, fromPrice: true });
    expect(landBasis(l, 300_000_000)).toEqual({ value: 300_000_000, fromPrice: false });
  });

  it('기관별 한도: 농협 기준표·신협 경락률, 최우선변제금은 빼지 않는다', () => {
    const l = toLand([row({})])!;
    const r = landLenders(l, 300_000_000, 20_000_000);
    expect(r.nh).not.toBeNull();
    expect(r.coop).not.toBeNull();
    expect(r.nh!.limit.gross).toBe(Math.floor((300_000_000 * r.nh!.ratio.ratio) / 100 / 10_000) * 10_000);
    expect(r.nh!.limit.available).toBe(r.nh!.limit.gross - 20_000_000);
    expect(r.coop!.limit.available).toBe(r.coop!.limit.gross - 20_000_000);
    expect(r.coop!.pick.label).toBe('임야');
    // 부산은 기준표에 없다
    const busan = toLand([row({ ldCode: '2644010100', ldCodeNm: '부산광역시 강서구 대저1동', lndcgrCodeNm: '답' })])!;
    expect(landLenders(busan, 100_000_000, 0).nh).toBeNull();
  });

  it('검색어 정리', () => {
    expect(cleanQuery('  양평군 양서면 <용담리> 100 ')).toBe('양평군 양서면 용담리 100');
    expect(cleanQuery('산 12-3')).toBe('산 12-3');
  });
});
