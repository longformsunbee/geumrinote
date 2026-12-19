// 마이크로 인터랙션 6: 단계형 입력 방향 슬라이드 (2026-12-19)
// 다음 질문으로 가면 새 질문이 오른쪽에서, 뒤로 가면 왼쪽에서 살짝 밀려 들어온다(24px, 0.22초, 흐렸다 또렷해짐).
// 넘어가는 순간에만 움직이고, 처음 열 때·같은 화면을 다시 그릴 때는 움직이지 않는다.
// transform/opacity만 써서 배치는 흔들리지 않는다. 동작 줄이기 설정이면 바로 바뀐다.

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** dir: 1 = 다음(오른쪽에서 들어옴), -1 = 뒤로(왼쪽에서 들어옴), 0 = 움직이지 않음 */
export function slideIn(el: HTMLElement, dir: number) {
  if (!dir || reduce()) return;
  el.getAnimations().forEach((a) => a.cancel());
  el.animate(
    [{ transform: `translateX(${24 * dir}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }],
    { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' },
  );
}
