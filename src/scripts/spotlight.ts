// 홈 '어떤 상황이세요?' 카드: 마우스가 있는 PC에서만 커서 주변을 은은하게 밝힌다.
// 여기서는 커서 위치만 카드에 적어 두고, 모양과 나타남·사라짐은 index.astro 의 CSS가 맡는다.
const pc = matchMedia('(hover: hover) and (pointer: fine)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

document.querySelectorAll<HTMLElement>('.sit a').forEach((card) => {
  let x = 0, y = 0, raf = 0;
  const place = () => {
    raf = 0;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${Math.round(x - r.left)}px`);
    card.style.setProperty('--my', `${Math.round(y - r.top)}px`);
  };
  const track = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !pc.matches || calm.matches) return;
    x = e.clientX; y = e.clientY;
    if (e.type === 'pointerenter') place(); // 밝아지기 전에 자리를 먼저 잡는다
    else if (!raf) raf = requestAnimationFrame(place);
  };
  card.addEventListener('pointerenter', track);
  card.addEventListener('pointermove', track);
});
