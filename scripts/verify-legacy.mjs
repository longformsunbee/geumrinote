// Phase 2 완료 기준 "legacy와 숫자 100% 일치" 확인용.
// legacy/index.html 의 값과 src/data/*.json 을 칸 하나하나 비교한다. 하나라도 다르면 exit 1.
// 실행: node scripts/verify-legacy.mjs
import { readFileSync } from 'node:fs';

const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const html = rd('../legacy/index.html');
const lit = (re) => Function(`"use strict";return (${html.match(re)[1]});`)();
const IDX = lit(/const IDX=(\[.*?\]);\r?\n/);
const CN = lit(/const CN=(\[.*?\]),CB=/);
const CB = lit(/,CB=(\[.*?\]);/);
const RATES = lit(/const RATES=(\{[\s\S]*?\]\]\}\});/);

const ind = JSON.parse(rd('../src/data/indicators.json'));
const br = JSON.parse(rd('../src/data/bank-rates.json'));

let checked = 0;
const bad = [];
const eq = (where, a, b) => { checked++; if (a !== b) bad.push(`${where}: legacy=${a} json=${b}`); };

IDX.forEach(([name, v, d, w, up], i) => {
  const it = ind.items[i];
  eq(`지표 ${name} 이름`, name, it.name);
  eq(`지표 ${name} 값`, Number(v.replace('%', '')), it.value);
  eq(`지표 ${name} 변동`, (up ? 1 : -1) * Number(d.replace(/[▲▼%p]/g, '')), it.change);
  eq(`지표 ${name} 라벨`, w, it.label);
});
CN.forEach((v, i) => eq(`코픽스 신규 추이 ${i}`, v, ind.cofixTrend[i].new));
CB.forEach((v, i) => eq(`코픽스 잔액 추이 ${i}`, v, ind.cofixTrend[i].balance));
eq('추이 개수', CN.length, ind.cofixTrend.length);

const tiers = br.tiers.slice(1);
for (const [key, p] of Object.entries(RATES)) {
  const jp = br.products.find((x) => x.key === key);
  eq(`${key} 상품명`, p.t, jp.title);
  eq(`${key} 은행 수`, p.d.length, jp.banks.length);
  p.d.forEach((r, bi) => {
    const jb = jp.banks[bi];
    eq(`${key} ${r[0]} 은행명`, r[0], jb.name);
    tiers.forEach((t, ti) => eq(`${key} ${r[0]} ${t}`, r[ti + 1], jb.rates[t]));
    eq(`${key} ${r[0]} 평균`, r[10], jb.rates.avg);
    eq(`${key} ${r[0]} 평균신용점수`, r[11], jb.avgCreditScore);
  });
}

console.log(`비교한 값 ${checked}개, 불일치 ${bad.length}개`);
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
