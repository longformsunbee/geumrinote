// 화면 그리기 도우미(아파트공감 src/lib/dom.ts 와 같음). 사용자가 쓴 글은 textContent 로만 넣는다(innerHTML 금지).
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;
type Child = Node | string | number | null | undefined | false;

export const h = (tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
};

export const setMsg = (el: HTMLElement | null, text: string, tone: 'err' | 'ok' | '' = '') => {
  if (!el) return;
  el.textContent = text;
  el.dataset.tone = tone;
  el.hidden = !text;
};
