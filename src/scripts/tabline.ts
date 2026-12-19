// 마이크로 인터랙션 3: 탭 표시 미끄러짐 (2026-12-19)
// 탭을 바꾸면 밑줄(또는 흰 알약)이 원래 자리에서 사라졌다 나타나는 대신, 새 탭으로 0.25초 동안 미끄러져 간다.
//  - 상단 메뉴: 마우스를 올리거나 키보드로 옮기면 밑줄이 따라가고, 벗어나면 지금 페이지 메뉴로 돌아온다.
//  - 대출 찾기 결과 탭(비교해 보기 등): 누른 탭으로 밑줄이 이동.
//  - 금리비교 상품·보는 방법 버튼: 흰 알약이 누른 버튼으로 이동.
// 색·두께·모양은 원래 표시와 같게 그리고, 원래 표시는 이 효과가 켜진 동안만 숨긴다(global.css .tl-on).
// 처음 그릴 때와 창 크기가 바뀔 때는 움직이지 않고 제자리에 둔다. transform만 써서 배치는 흔들리지 않는다.
// 동작 줄이기 설정이면 움직임 없이 바로 옮겨진다.

interface Conf { sel: string; item: string; active: string; kind: 'line' | 'pill'; hover?: boolean }
const CONF: Conf[] = [
  { sel: 'header .main ul', item: 'a', active: '[aria-current="page"]', kind: 'line', hover: true },
  { sel: '.ckr .tabs', item: 'button[role="tab"]', active: '[aria-selected="true"]', kind: 'line' },
  { sel: '.rt .seg', item: '.segb', active: '[aria-pressed="true"]', kind: 'pill' },
];

const done = new WeakSet<Element>();

function attach(box: HTMLElement, c: Conf) {
  if (done.has(box)) return;
  done.add(box);
  const bar = document.createElement('span');
  bar.className = `tl-bar tl-${c.kind}`;
  bar.setAttribute('aria-hidden', 'true');
  box.prepend(bar);
  box.classList.add('tl-on');
  let shown = false;

  const place = (el: HTMLElement | null, animate: boolean) => {
    if (!el || !el.offsetParent) {
      bar.style.opacity = '0';
      shown = false;
      return;
    }
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    const x = r.left - b.left + box.scrollLeft - box.clientLeft;
    const y = c.kind === 'line' ? r.bottom - b.top + box.scrollTop - box.clientTop : r.top - b.top + box.scrollTop - box.clientTop;
    // 알약은 둥근 모서리가 늘어나 찌그러지지 않게 폭을 직접 준다(떠 있는 막대라 주변 배치에는 영향 없음)
    if (c.kind === 'pill') { bar.style.height = `${r.height}px`; bar.style.width = `${r.width}px`; }
    // 안 보이던 상태에서 처음 나타날 때는 미끄러지지 않고 그 자리에서 나타나게
    bar.classList.toggle('tl-anim', animate && shown);
    bar.style.transform = c.kind === 'pill' ? `translate(${x}px, ${y}px)` : `translate(${x}px, ${y}px) scaleX(${r.width})`;
    bar.style.opacity = '1';
    shown = true;
  };
  const cur = () => box.querySelector<HTMLElement>(`${c.item}${c.active}`);

  place(cur(), false);
  new MutationObserver(() => place(cur(), true)).observe(box, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-selected', 'aria-pressed'] });
  new ResizeObserver(() => place(cur(), false)).observe(box);
  if (c.hover) {
    const to = (e: Event) => {
      const el = (e.target as Element).closest<HTMLElement>(c.item);
      if (el && box.contains(el)) place(el, true);
    };
    box.addEventListener('pointerover', to);
    box.addEventListener('focusin', to);
    const back = () => place(cur(), true);
    box.addEventListener('pointerleave', back);
    box.addEventListener('focusout', (e) => { if (!box.contains((e as FocusEvent).relatedTarget as Node)) back(); });
  }
}

function scan(root: ParentNode) {
  for (const c of CONF) root.querySelectorAll<HTMLElement>(c.sel).forEach((b) => attach(b, c));
}

scan(document);
// 결과 탭처럼 나중에 그려지는 탭도 잡는다
new MutationObserver((ms) => {
  for (const m of ms) m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) scan(n.parentElement ?? n); });
}).observe(document.body, { childList: true, subtree: true });
