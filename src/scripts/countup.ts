// 마이크로 인터랙션 2: 숫자 카운트업 (2026-12-19)
// 숫자가 바뀔 때 이전 값에서 새 값까지 0.3초 동안 촤라락 올라가거나 내려간다.
// 글자 모양(억·만원, 원, %, 소수 자릿수, 쉼표, − 부호)은 최종 값과 같은 형식을 유지한다.
// 동작 줄이기 설정이면 바로 최종 값만 보여 준다. 글자만 바꾸므로 배치는 그대로다.
import { manwon } from '../lib/calc';

const DUR = 300;
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// 억·만원 표기(예: 2억 825만원, 6,000만원, 1억원) — 원 단위로 다룬다
const KR = /([−-]?)((\d[\d,]*)억(?:\s(\d[\d,]*)만)?원|(\d[\d,]*)만원)/;
const NUM = /([−+-]?)(\d[\d,]*(?:\.\d+)?)/;
const n = (s?: string) => (s ? Number(s.replace(/,/g, '')) : 0);

interface Tok { start: number; end: number; value: number; fmt: (v: number) => string }

function token(text: string): Tok | null {
  const k = KR.exec(text);
  if (k) {
    const neg = !!k[1];
    const won = k[5] !== undefined ? n(k[5]) * 1e4 : n(k[3]) * 1e8 + n(k[4]) * 1e4;
    return { start: k.index, end: k.index + k[0].length, value: neg ? -won : won, fmt: (v) => manwon(v) };
  }
  const m = NUM.exec(text);
  if (!m) return null;
  const raw = m[2];
  const dec = raw.includes('.') ? raw.split('.')[1].length : 0;
  const comma = raw.includes(',');
  const sign = m[1];
  const value = n(raw) * (sign === '−' || sign === '-' ? -1 : 1);
  return {
    start: m.index, end: m.index + m[0].length, value,
    fmt: (v) => {
      const a = Math.abs(v);
      const s = comma ? a.toLocaleString('ko-KR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : a.toFixed(dec);
      return (v < 0 ? (sign === '-' ? '-' : '−') : sign === '+' ? '+' : '') + s;
    },
  };
}

/** el 안에서 숫자가 들어 있는 첫 글자 조각 */
function textNode(el: Element): Text | null {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode() as Text | null; t; t = w.nextNode() as Text | null) if (/\d/.test(t.data)) return t;
  return null;
}

const running = new WeakMap<Text, number>();
const runId = new WeakMap<Text, number>();
let seq = 0;

function run(node: Text, from: number, tok: Tok, finalText: string) {
  const prev = running.get(node);
  if (prev) cancelAnimationFrame(prev);
  if (reduce() || from === tok.value) { runId.set(node, ++seq); node.data = finalText; return; }
  const head = finalText.slice(0, tok.start), tail = finalText.slice(tok.end);
  const me = ++seq; runId.set(node, me);
  node.data = head + tok.fmt(from) + tail; // 첫 프레임 전에 최종 값이 번쩍 보이지 않게
  const t0 = performance.now();
  const step = (now: number) => {
    const p = Math.min(1, Math.max(0, (now - t0) / DUR)); // 프레임 시각이 시작 시각보다 앞설 수 있어 0 아래로 내려가지 않게
    const e = 1 - Math.pow(1 - p, 3);
    if (p >= 1) { node.data = finalText; running.delete(node); return; }
    node.data = head + tok.fmt(from + (tok.value - from) * e) + tail;
    running.set(node, requestAnimationFrame(step));
  };
  running.set(node, requestAnimationFrame(step));
  // 화면이 가려져 애니메이션 프레임이 멈춰도 결국 최종 값이 보이게
  window.setTimeout(() => { if (runId.get(node) === me) { const id = running.get(node); if (id) cancelAnimationFrame(id); running.delete(node); node.data = finalText; } }, DUR + 120);
}

/** 계산기 결과처럼 값이 바뀌는 곳: 이전 값에서 새 값으로. 처음 그릴 때(이전 값 없음)는 움직이지 않는다 */
export function setCount(el: HTMLElement, text: string) {
  const old = el.dataset.cuVal;
  const tok = token(text);
  el.textContent = text;
  if (!tok) { delete el.dataset.cuVal; return; }
  el.dataset.cuVal = String(tok.value);
  if (old === undefined) return;
  const node = textNode(el);
  if (node) run(node, Number(old), tok, text);
}

/** 버튼을 눌러 새로 그린 결과: 0에서 최종 값까지 */
export function countIn(root: ParentNode, selector: string) {
  root.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    const node = textNode(el);
    if (!node) return;
    const tok = token(node.data);
    if (tok) run(node, 0, tok, node.data);
  });
}
