// 토지 담보가치 조회 (/tools/land/, 2026-12-09 운영자 요청 "토지대출 진행하자")
// - 땅 정보: 국토교통부 브이월드(공간정보 오픈플랫폼) 토지특성정보 — 지목·면적·개별공시지가·용도지역·도로접면
// - 기관 A(농협): 기관 기준표의 토지 품목 비율(숫자는 화면에 보이지 않음) — coop-ltv.ts
// - 기관 B(신협·새마을금고): 시·군·구 토지 경락률로 정한 비율 — coop-ltv.ts
// - 산림조합: 기준을 받기 전까지 상담 때 확인
import { tableRatio, auctionPick, limitAt, type AuctionPick, type TableRatio } from './coop-ltv';
import { sgg } from './sgg';

/** 법정동 코드 앞 2자리 → 사이트 시·도 코드 (강원·전북은 특별자치도 전환 후 새 코드도 함께) */
const SIDO_CODE: Record<string, string> = {
  '11': 'seoul', '26': 'busan', '27': 'daegu', '28': 'incheon', '29': 'gwangju', '30': 'daejeon', '31': 'ulsan', '36': 'sejong',
  '41': 'gyeonggi', '42': 'gangwon', '51': 'gangwon', '43': 'chungbuk', '44': 'chungnam', '45': 'jeonbuk', '52': 'jeonbuk',
  '46': 'jeonnam', '47': 'gyeongbuk', '48': 'gyeongnam', '50': 'jeju',
};
export const sidoOf = (ldCode: string) => SIDO_CODE[ldCode.slice(0, 2)] ?? '';
const SIDO_LABEL: Record<string, string> = {
  seoul: '서울', busan: '부산', daegu: '대구', incheon: '인천', gwangju: '광주', daejeon: '대전', ulsan: '울산', sejong: '세종',
  gyeonggi: '경기', gangwon: '강원', chungbuk: '충북', chungnam: '충남', jeonbuk: '전북', jeonnam: '전남', gyeongbuk: '경북', gyeongnam: '경남', jeju: '제주',
};
export const sidoLabelOf = (sido: string) => SIDO_LABEL[sido] ?? '';

/** "경기도 수원시 장안구 정자동" → 경락률·기준표에서 쓰는 시·군·구 이름(수원시). 세종은 세종시 */
export function sggOf(sido: string, ldCodeNm: string): string {
  if (sido === 'sejong') return '세종시';
  const parts = ldCodeNm.trim().split(/\s+/);
  const name = parts[1] ?? '';
  const known = sgg.regions[sido];
  if (known?.[name]) return name;
  // 광역시 안의 군(예: 대구 군위군)·자치구는 이름 그대로, 모르는 이름도 그대로 둔다
  return name;
}

/** 지목 → 기관 기준표 토지 품목 */
export function itemOfJimok(jimok: string): string {
  const j = jimok.replace(/\s/g, '');
  if (j === '대') return 'ld-bare';
  if (j === '잡종지') return 'ld-misc';
  if (j === '전' || j === '답' || j === '과수원') return 'ld-farm';
  if (j === '목장용지') return 'ld-ranch';
  if (j === '임야') return 'ld-forest';
  return 'ld-etc';
}
export const ITEM_LABEL: Record<string, string> = {
  'ld-bare': '대지(나대지)', 'ld-misc': '잡종지', 'ld-farm': '농지(전·답·과수원)', 'ld-ranch': '목장용지', 'ld-forest': '임야', 'ld-etc': '그 밖의 토지',
};

/** 브이월드 토지특성정보 한 줄(필요한 칸만) */
export interface LandRow {
  pnu: string; ldCode: string; ldCodeNm: string; mnnmSlno: string; regstrSeCodeNm?: string;
  lndcgrCodeNm: string; lndpclAr: string; pblntfPclnd: string; stdrYear: string; stdrMt?: string;
  prposArea1Nm?: string; prposArea2Nm?: string; roadSideCodeNm?: string; tpgrphFrmCodeNm?: string; tpgrphHgCodeNm?: string; ladUseSittnNm?: string;
}
export interface Land {
  pnu: string; address: string; sido: string; sidoLabel: string; sgg: string;
  jimok: string; item: string; area: number; pyeong: number; price: number; total: number; year: string;
  zone: string; road: string; shape: string; height: string; use: string;
}
/** 여러 해 자료 중 가장 최근 해(공시지가가 있는 해)를 골라 화면용으로 바꾼다 */
export function toLand(rows: LandRow[]): Land | null {
  const ok = rows.filter((r) => Number(r.pblntfPclnd) > 0 && Number(r.lndpclAr) > 0);
  if (!ok.length) return null;
  const r = ok.reduce((a, b) => (`${b.stdrYear}${b.stdrMt ?? ''}` > `${a.stdrYear}${a.stdrMt ?? ''}` ? b : a));
  const sido = sidoOf(r.ldCode);
  const area = Number(r.lndpclAr);
  const price = Number(r.pblntfPclnd);
  const mountain = r.regstrSeCodeNm === '산' || r.pnu.charAt(10) === '2';
  return {
    pnu: r.pnu, address: `${r.ldCodeNm} ${mountain ? '산 ' : ''}${r.mnnmSlno}`, sido, sidoLabel: sidoLabelOf(sido), sgg: sggOf(sido, r.ldCodeNm),
    jimok: r.lndcgrCodeNm, item: itemOfJimok(r.lndcgrCodeNm), area, pyeong: Math.round((area / 3.3058) * 10) / 10,
    price, total: Math.round(area * price), year: r.stdrYear,
    zone: [r.prposArea1Nm, r.prposArea2Nm].filter((z) => z && z !== '지정되지않음').join(' · '),
    road: r.roadSideCodeNm ?? '', shape: r.tpgrphFrmCodeNm ?? '', height: r.tpgrphHgCodeNm ?? '', use: r.ladUseSittnNm ?? '',
  };
}

/** 한도 계산의 기준 금액: 감정가(또는 예상 시세)를 적으면 그 값, 없으면 공시지가 총액 */
export function landBasis(land: Land, appraisal: number): { value: number; fromPrice: boolean } {
  return appraisal > 0 ? { value: appraisal, fromPrice: false } : { value: land.total, fromPrice: true };
}

export interface LenderResult {
  nh: { ratio: TableRatio; limit: { gross: number; available: number } } | null;
  coop: { pick: AuctionPick; limit: { gross: number; available: number } } | null;
}
/** 기관별 예상 한도. 토지는 최우선변제금을 빼지 않는다 */
export function landLenders(land: Land, basis: number, existing: number): LenderResult {
  const tr = tableRatio(land.sido, land.sgg, land.item);
  const ap = auctionPick(land.sido, land.sgg, land.item, land.sidoLabel);
  return {
    nh: tr ? { ratio: tr, limit: limitAt({ basis, ratio: tr.ratio, existing, deduct: 0 }) } : null,
    coop: ap ? { pick: ap, limit: limitAt({ basis, ratio: ap.ratio, existing, deduct: 0 }) } : null,
  };
}

/** 주소 검색어 정리: 지번 주소만 받는다(도로명은 브이월드 검색에서 지번 결과가 안 나올 수 있음) */
export const cleanQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
