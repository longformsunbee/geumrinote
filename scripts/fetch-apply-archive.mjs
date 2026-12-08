// 최근 12개월 청약 단지 목록 → src/data/apply-archive.json
// 출처: 공공데이터포털 "한국부동산원_청약홈 분양정보 조회 서비스" (APT 분양정보 상세).
// 실행: ONBID_KEY(공공데이터포털 일반 인증키, Decoding)를 환경변수로 주고
//   node scripts/fetch-apply-archive.mjs [시작일 YYYY-MM-DD]
// 분양주택만 남기고, 입주 예정월이 이미 지난 단지(중도금이 끝난 단지)는 뺀다.
import { writeFileSync } from 'node:fs';

const KEY = process.env.ONBID_KEY;
if (!KEY) { console.error('ONBID_KEY 환경변수가 없습니다.'); process.exit(1); }
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 한국 시간
const from = process.argv[2] ?? (() => { const d = new Date(today); d.setUTCFullYear(d.getUTCFullYear() - 1); return d.toISOString().slice(0, 10); })();
const BASE = 'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail';

const rows = [];
for (let page = 1; ; page++) {
  const u = `${BASE}?page=${page}&perPage=200&cond%5BRCRIT_PBLANC_DE%3A%3AGTE%5D=${from}&serviceKey=${encodeURIComponent(KEY)}`;
  const r = await fetch(u);
  if (!r.ok) throw new Error(`HTTP ${r.status} (page ${page})`);
  const j = await r.json();
  rows.push(...j.data);
  if (rows.length >= j.matchCount || j.data.length === 0) break;
}

const ym = (s) => (s && /^\d{6}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : null);
const thisYm = today.slice(0, 7);
const seen = new Set();
const complexes = rows
  .filter((d) => d.RENT_SECD === '0' || d.RENT_SECD_NM === '분양주택')
  .map((d) => ({
    id: d.HOUSE_MANAGE_NO,
    name: (d.HOUSE_NM ?? '').trim(),
    kind: d.HOUSE_DTL_SECD_NM === '국민' ? 'public' : 'private',
    region: d.SUBSCRPT_AREA_CODE_NM ?? '',
    address: (d.HSSPLY_ADRES ?? '').trim(),
    households: d.TOT_SUPLY_HSHLDCO ?? null,
    noticeDate: d.RCRIT_PBLANC_DE,
    receiptFrom: d.RCEPT_BGNDE ?? null,
    winnerDate: d.PRZWNER_PRESNATN_DE ?? null,
    contractFrom: d.CNTRCT_CNCLS_BGNDE ?? null,
    moveIn: ym(d.MVN_PREARNGE_YM),
    builder: (d.CNSTRCT_ENTRPS_NM ?? '').trim() || null,
    developer: (d.BSNS_MBY_NM ?? '').trim() || null,
    noticeUrl: d.PBLANC_URL,
  }))
  .filter((c) => !c.moveIn || c.moveIn >= thisYm)
  .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
  .sort((a, b) => b.noticeDate.localeCompare(a.noticeDate) || a.name.localeCompare(b.name, 'ko'));

const out = {
  checkedAt: today,
  from,
  source: '한국부동산원 청약홈 APT 분양정보 (공공데이터포털 청약홈 분양정보 조회 서비스)',
  sourceUrl: 'https://www.applyhome.co.kr',
  complexes,
};
writeFileSync(new URL('../src/data/apply-archive.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`받은 공고 ${rows.length}건 → 분양주택·입주 전 ${complexes.length}개 단지 (${from} ~ ${today})`);
