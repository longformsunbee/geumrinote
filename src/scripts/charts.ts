// 계산기용 아주 작은 SVG 막대 그래프. 그래프만으로 정보를 주지 않도록 aria-label 요약 + "표로 보기"를 같이 만든다.
import { manwon } from '../lib/calc';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function balanceChart(values: number[], opts: { title: string; unitLabel?: (i: number) => string }): string {
  const label = opts.unitLabel ?? ((i: number) => `${i}년`);
  const W = 600, H = 190, top = 14, bottom = 28, left = 6, right = 6;
  const max = Math.max(...values, 1);
  const n = values.length;
  const slot = (W - left - right) / n;
  const bw = Math.max(2, Math.min(28, slot * 0.66));
  const step = Math.ceil(n / 8); // 아래 눈금은 8개 안팎만
  const bars = values.map((v, i) => {
    const h = Math.max(1.5, (v / max) * (H - top - bottom));
    const x = left + slot * i + (slot - bw) / 2;
    const y = H - bottom - h;
    const tick = i % step === 0 || i === n - 1
      ? `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" style="fill:var(--sub);font-size:12px">${esc(label(i))}</text>` : '';
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" style="fill:var(--brand)"><title>${esc(`${label(i)} 후 ${manwon(v)}`)}</title></rect>${tick}`;
  }).join('');
  const mid = Math.floor((n - 1) / 2);
  const summary = `${opts.title}: 처음 ${manwon(values[0])}, ${label(mid)} 후 ${manwon(values[mid])}, ${label(n - 1)} 후 ${manwon(values[n - 1])}`;
  const rows = values.map((v, i) => `<tr><td>${esc(label(i))} 후</td><td>${manwon(v)}</td></tr>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">`
    + `<line x1="0" x2="${W}" y1="${H - bottom}" y2="${H - bottom}" style="stroke:var(--line)" />${bars}</svg>`
    + `<details><summary>표로 보기</summary><table class="ttable"><thead><tr><th scope="col">시점</th><th scope="col">남은 원금</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}
