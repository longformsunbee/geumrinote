// 마이크로 인터랙션 4: 표 정렬 이동 (2026-12-19)
// 정렬을 바꾸면 줄이 순간이동하지 않고, 원래 자리에서 새 자리로 0.3초 동안 미끄러져 간다(FLIP 방식).
//  1) 바꾸기 전 각 줄의 위치를 재고  2) 표를 새로 그린 뒤  3) 같은 줄을 원래 자리만큼 밀어 놓았다가 제자리로 풀어 준다.
// 새로 생긴 줄은 움직이지 않는다. transform만 써서 표 배치는 흔들리지 않는다. 동작 줄이기 설정이면 바로 바뀐다.

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function flipRows(box: HTMLElement, rowSel: string, keyOf: (el: HTMLElement) => string | undefined, mutate: () => void) {
  if (reduce()) { mutate(); return; }
  const before = new Map<string, number>();
  box.querySelectorAll<HTMLElement>(rowSel).forEach((el) => { const k = keyOf(el); if (k) before.set(k, el.getBoundingClientRect().top); });
  mutate();
  box.querySelectorAll<HTMLElement>(rowSel).forEach((el) => {
    const k = keyOf(el);
    const top = k === undefined ? undefined : before.get(k);
    if (top === undefined) return;
    const dy = top - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  });
}
