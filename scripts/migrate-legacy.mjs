// legacy/index.html 의 금리·지표 값을 src/data/*.json 으로 옮긴다 (Phase 2, 1회용).
// 값을 새로 만들지 않는다. 옛 파일의 배열 리터럴을 그대로 읽어 GUIDE.md 12-2 스키마로 바꿀 뿐이다.
// 실행: node scripts/migrate-legacy.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const html = readFileSync(new URL('../legacy/index.html', import.meta.url), 'utf8');
const grab = (re, what) => {
  const m = html.match(re);
  if (!m) throw new Error(`legacy에서 ${what}을(를) 찾지 못함`);
  return m[1];
};
const lit = (src) => Function(`"use strict";return (${src});`)();

const IDX = lit(grab(/const IDX=(\[.*?\]);\r?\n/, 'IDX'));
const CM = lit(grab(/const CM=(\[.*?\]);/, 'CM'));
const CN = lit(grab(/const CN=(\[.*?\]),CB=/, 'CN'));
const CB = lit(grab(/,CB=(\[.*?\]);/, 'CB'));
const RATES = lit(grab(/const RATES=(\{[\s\S]*?\]\]\}\});/, 'RATES').replace(/;$/, ''));

const num = (s) => Number(String(s).replace(/[^\d.]/g, ''));
const mmdd = (s) => {
  const [m, d] = String(s).match(/(\d+)\.(\d+)/).slice(1).map(Number);
  return `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
const IDS = ['base', 'cofix_new', 'cofix_balance', 'cofix_new_balance', 'cofix_short'];

const indicators = {
  checkedAt: '2026-12-03',
  items: IDX.map(([name, v, d, w, up], i) => ({
    id: IDS[i],
    name,
    value: num(v),
    change: (up ? 1 : -1) * num(d),
    announcedAt: mmdd(w),
    label: w,
    source: i === 0 ? '한국은행' : '은행연합회 COFIX 공시',
    sourceUrl: i === 0 ? 'https://www.bok.or.kr' : 'https://portal.kfb.or.kr/compare/cofix.php',
  })),
  cofixTrendNote: '대상월 기준 (공시는 다음 달 15일 전후)',
  cofixTrend: CM.map((m, i) => ({
    month: i === 0 ? `20${m.replace('.', '-')}` : `2026-${String(m).padStart(2, '0')}`,
    new: CN[i],
    balance: CB[i],
  })),
};

const TIER_IDS = ['951-1000', '901-950', '851-900', '801-850', '751-800', '701-750', '651-700', '601-650', '<=600'];
const PRODUCT_IDS = { mortgage: 'mortgage_amortizing', jeonse: 'jeonse', credit: 'credit_general' };
const bankRates = {
  disclosedAt: '2026-11',
  basis: '2026-10 신규취급액',
  nextDisclosure: '2026-12-29',
  source: '은행연합회 소비자포털 가계대출금리 은행별 비교공시',
  sourceUrl: 'https://portal.kfb.or.kr',
  tiers: ['avg', ...TIER_IDS],
  products: Object.entries(RATES).map(([key, p]) => ({
    key,
    product: PRODUCT_IDS[key],
    title: p.t,
    banks: p.d.map((r) => ({
      name: r[0],
      rates: Object.fromEntries([['avg', r[10]], ...TIER_IDS.map((t, i) => [t, r[i + 1]])]),
      avgCreditScore: r[11],
    })),
  })),
};

const meta = {
  checkedAt: '2026-12-03',
  nextDisclosures: [
    { id: 'kfb', name: '은행연합회 가계대출금리 공시', date: '2026-12-29' },
    { id: 'cofix', name: '코픽스 공시', date: '2026-12-15' },
  ],
};

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
const out = (f, o) => writeFileSync(new URL(`../src/data/${f}`, import.meta.url), JSON.stringify(o, null, 2) + '\n');
out('indicators.json', indicators);
out('bank-rates.json', bankRates);
out('meta.json', meta);
console.log('indicators', indicators.items.length, 'trend', indicators.cofixTrend.length,
  '| products', bankRates.products.map((p) => `${p.key}:${p.banks.length}`).join(' '));
