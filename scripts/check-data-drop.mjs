// 자동 갱신 안전장치: 받은 자료의 건수가 직전 커밋보다 크게 줄었으면 실패(→ 반영 안 함, 이슈로 알림).
// 사용: node scripts/check-data-drop.mjs   (자료를 받은 뒤, 커밋 전에)
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const CHECKS = [
  { file: 'src/data/apply-archive.json', count: (d) => d.complexes.length, min: 0.7, label: '청약 단지' },
  { file: 'src/data/redevelopment.json', count: (d) => d.projects.filter((p) => p.sido === '서울').length, min: 0.8, label: '서울 정비구역' },
  { file: 'src/data/redevelopment.json', count: (d) => d.projects.filter((p) => p.sido === '인천').length, min: 0.7, label: '인천 정비구역' },
  { file: 'src/data/redevelopment.json', count: (d) => d.projects.filter((p) => p.sido === '경기').length, min: 0.8, label: '경기 정비구역' },
  { file: 'src/data/redevelopment-national.json', count: (d) => d.projects.length, min: 0.8, label: '수도권 밖 정비구역' },
];
let bad = 0;
for (const c of CHECKS) {
  let prev;
  try { prev = c.count(JSON.parse(execSync(`git show HEAD:${c.file}`, { encoding: 'utf8', maxBuffer: 64 << 20 }))); } catch { continue; }
  const now = c.count(JSON.parse(readFileSync(c.file, 'utf8')));
  const ok = now >= prev * c.min;
  console.log(`${ok ? 'OK ' : '급감'} ${c.label}: ${prev} → ${now}`);
  if (!ok) bad++;
}
process.exit(bad ? 1 : 0);
