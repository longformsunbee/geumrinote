// 계산기 공통 동작 (GUIDE 9-5): 입력 즉시 재계산 · 금액 쉼표 + 한글 미리보기 · QuickChips
// · 주소(쿼리스트링)로 값 복원 · "이 결과 링크 복사" · "초기화".
import { koreanAmount } from '../lib/calc';
import { isDateStr } from '../lib/timeline';

export type Values = Record<string, number | string>;
type Kind = 'money' | 'decimal' | 'int' | 'radio' | 'date' | 'select';

const MAX_DIGITS = 13; // 9조 원대까지

export function initTool(render: (v: Values) => void) {
  const form = document.getElementById('tool-form') as HTMLFormElement;
  const fields = [...form.querySelectorAll<HTMLElement>('[data-key]')];
  const status = document.querySelector<HTMLElement>('[data-status]');
  const kindOf = (el: HTMLElement) => el.dataset.kind as Kind;

  const say = (msg: string) => {
    if (!status) return;
    status.textContent = msg;
    window.setTimeout(() => { if (status.textContent === msg) status.textContent = ''; }, 4000);
  };

  /* ---- 값 읽기 ---- */
  const num = (el: HTMLInputElement) => {
    const k = kindOf(el);
    const raw = k === 'decimal' ? el.value.replace(/[^0-9.]/g, '') : el.value.replace(/\D/g, '');
    let v = k === 'decimal' ? parseFloat(raw) : Number(raw);
    if (!Number.isFinite(v)) v = 0;
    const max = el.dataset.max ? Number(el.dataset.max) : Infinity;
    return Math.min(Math.max(v, Number(el.dataset.min ?? 0)), max);
  };
  const valueOf = (el: HTMLElement): number | string => {
    const k = kindOf(el);
    if (k === 'radio') return (el.querySelector<HTMLInputElement>('input:checked')?.value) ?? (el.dataset.default ?? '');
    if (k === 'date' || k === 'select') return (el as HTMLInputElement).value;
    return num(el as HTMLInputElement);
  };
  const read = (): Values => Object.fromEntries(fields.map((el) => [el.dataset.key!, valueOf(el)]));

  /* ---- 값 쓰기 ---- */
  const preview = (el: HTMLInputElement) => {
    const ko = form.querySelector<HTMLElement>(`[data-ko-for="${el.id}"]`);
    if (!ko) return;
    const raw = Number(el.value.replace(/\D/g, '')) || 0;
    const max = el.dataset.max ? Number(el.dataset.max) : Infinity;
    ko.classList.toggle('warn', raw > max);
    ko.textContent = raw > max ? `최대 ${koreanAmount(max)}까지 계산합니다` : raw > 0 ? koreanAmount(raw) : '';
  };
  /** 쉼표를 다시 넣되, 커서는 같은 숫자 뒤에 둔다 */
  const fmtMoney = (el: HTMLInputElement) => {
    const pos = el.selectionStart ?? el.value.length;
    const before = el.value.slice(0, pos).replace(/\D/g, '').length;
    const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, MAX_DIGITS);
    const f = d ? Number(d).toLocaleString('ko-KR') : '';
    if (f !== el.value) {
      el.value = f;
      if (document.activeElement === el) {
        let i = 0, seen = 0;
        while (i < f.length && seen < before) { if (/\d/.test(f[i])) seen++; i++; }
        el.setSelectionRange(i, i);
      }
    }
    preview(el);
  };
  const set = (key: string, v: number | string) => {
    const el = fields.find((f) => f.dataset.key === key);
    if (!el) return;
    const k = kindOf(el);
    if (k === 'radio') {
      const r = el.querySelector<HTMLInputElement>(`input[value="${CSS.escape(String(v))}"]`);
      if (r) r.checked = true;
    } else if (k === 'date' || k === 'select') {
      (el as HTMLInputElement).value = String(v);
    } else {
      const input = el as HTMLInputElement;
      const n = typeof v === 'number' ? v : Number(v);
      if (!Number.isFinite(n)) return;
      input.value = k === 'money' ? Math.round(n).toLocaleString('ko-KR') : String(Math.round(n * 1000) / 1000);
      if (k === 'money') preview(input);
    }
  };

  const update = () => render(read());

  /* ---- 이벤트 ---- */
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.kind === 'money') fmtMoney(t);
    update();
  });
  form.addEventListener('change', update);
  form.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-chip-for]');
    if (!b) return;
    const input = document.getElementById(b.dataset.chipFor!) as HTMLInputElement;
    const cur = num(input);
    let v = b.dataset.set !== undefined ? Number(b.dataset.set) : cur + Number(b.dataset.add ?? 0);
    const max = input.dataset.max ? Number(input.dataset.max) : Infinity;
    v = Math.min(Math.max(v, Number(input.dataset.min ?? 0)), max);
    set(input.id, v);
    update();
  });

  const defaults = () => fields.forEach((el) => {
    const d = el.dataset.default ?? '';
    set(el.dataset.key!, kindOf(el) === 'radio' || kindOf(el) === 'date' || kindOf(el) === 'select' ? d : Number(d));
  });

  document.querySelector('[data-reset]')?.addEventListener('click', () => {
    defaults();
    history.replaceState(null, '', location.pathname);
    update();
    say('처음 값으로 되돌렸습니다.');
  });

  document.querySelector('[data-copy]')?.addEventListener('click', async () => {
    const q = new URLSearchParams();
    Object.entries(read()).forEach(([k, v]) => { if (v !== '') q.set(k, String(v)); });
    const link = `${location.origin}${location.pathname}?${q}`;
    history.replaceState(null, '', `${location.pathname}?${q}`);
    try {
      await navigator.clipboard.writeText(link);
      say('링크를 복사했습니다. 이 링크를 열면 같은 조건으로 계산됩니다.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      say(ok ? '링크를 복사했습니다.' : '복사하지 못했습니다. 주소창의 주소를 복사해 주세요.');
    }
  });

  /* ---- 주소로 값 복원 ---- */
  const params = new URLSearchParams(location.search);
  fields.forEach((el) => {
    const key = el.dataset.key!;
    const v = params.get(key);
    if (v === null) return;
    const k = kindOf(el);
    if (k === 'date') { if (isDateStr(v)) set(key, v); }
    else if (k === 'radio' || k === 'select') set(key, v);
    else { const n = parseFloat(v); if (Number.isFinite(n) && n >= 0) set(key, n); }
  });
  form.querySelectorAll<HTMLInputElement>('input[data-kind="money"]').forEach(preview);
  update();

  return { read, set, update };
}
