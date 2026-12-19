// 마이크로 인터랙션 1: 누름 피드백 (2026-12-19)
// 버튼처럼 생긴 것(버튼·선택지 카드·칩·작은 신청 버튼 등)을 누르는 동안 살짝 줄었다가, 떼면 스프링처럼 돌아온다.
// 페이지마다 따로 만든 버튼이 많아 클래스 목록 대신 "버튼처럼 생겼는지"(배경 또는 테두리 + 둥근 모서리 + 안쪽 여백)로 고른다.
// 공용 버튼(.btn)과 홈 상황 카드(.press)는 CSS(:active)만으로 동작하므로 여기서는 건너뛴다.
// 넓은 줄(은행 줄 등)은 0.94까지 줄이면 크게 출렁이므로, 줄어드는 폭을 좌우 합쳐 24px 안쪽으로 제한한다.
// 동작 줄이기 설정이면 아무것도 하지 않는다. transform만 바꿔서 주변 배치는 흔들리지 않는다.

const TARGET = 'a, button, label, summary, [role="button"], input[type="submit"], input[type="button"]';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

function buttonLike(el: HTMLElement): boolean {
  if (el.matches('.btn, .press, :disabled, [aria-disabled="true"]')) return false;
  if (el.closest('.no-press')) return false;
  if (el.matches('button, [role="button"], input')) return true;
  const cs = getComputedStyle(el);
  if (cs.display === 'inline') return false; // 문장 속 글자 링크
  const bg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
  const border = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none';
  const round = parseFloat(cs.borderTopLeftRadius) >= 6;
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingLeft) >= 10;
  return (bg || border) && round && pad;
}

let cur: HTMLElement | null = null;
let timer = 0;

function release() {
  if (!cur) return;
  const el = cur;
  cur = null;
  el.classList.remove('is-pressing');
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { el.classList.remove('press-ready'); el.style.removeProperty('--press-scale'); }, 320);
}

document.addEventListener('pointerdown', (e) => {
  if (reduce.matches || e.button > 0) return;
  const el = (e.target as Element | null)?.closest<HTMLElement>(TARGET);
  if (!el || !buttonLike(el)) return;
  release();
  window.clearTimeout(timer);
  const w = el.getBoundingClientRect().width || 1;
  el.style.setProperty('--press-scale', String(Math.max(0.94, 1 - 24 / w)));
  el.classList.add('press-ready', 'is-pressing');
  cur = el;
}, { passive: true });
for (const t of ['pointerup', 'pointercancel', 'dragstart'] as const) document.addEventListener(t, release, { passive: true });
document.addEventListener('pointerout', (e) => { if (cur && e.target === cur && !cur.contains(e.relatedTarget as Node)) release(); }, { passive: true });
window.addEventListener('blur', release);
