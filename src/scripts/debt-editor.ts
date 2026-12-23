// 기존 대출 '종류별로 계산하기' (맞춤 진단 /check/ · 단지별 한도 /tools/apt-limit/ 공용).
// 금액 질문 칸 아래에 붙어, 고른 대출들의 DSR 1년 원리금 합계를 그 칸에 넣어 준다. 계산은 src/lib/dsr.ts
import regJson from '../data/regulation.json';
import { DEBT_KINDS, debtKind, debtAnnual, type DebtKind } from '../lib/dsr';
import { manwon } from '../lib/calc';

interface Row { k: string; b: string; i: string; y: string }
export interface DebtStore { open: boolean; rows: Row[] }
export const newDebtStore = (): DebtStore => ({ open: false, rows: [] });
const MAX_ROWS = 5;

export interface DebtEditor { el: HTMLElement; /** 빈칸이 남은 대출이 있으면 안내 문구 */ incomplete: () => string | null }

export function debtEditor(input: HTMLInputElement, store: DebtStore): DebtEditor {
  const root = document.createElement('details');
  root.className = 'de';
  root.open = store.open;
  root.addEventListener('toggle', () => { store.open = root.open; });
  const sum = document.createElement('summary');
  sum.textContent = '대출 종류별로 계산하기';
  const help = document.createElement('p');
  help.className = 'de-help';
  help.textContent = '이자만 내는 신용대출·마이너스통장은 심사에서 원금도 나눠 더해요. 종류를 고르면 심사 방식으로 합계를 계산해 위 칸에 넣어 드려요.';
  const list = document.createElement('div');
  list.className = 'de-list';
  const total = document.createElement('p');
  total.className = 'de-total';
  total.setAttribute('aria-live', 'polite');
  root.append(sum, help, list, total);

  const calc = (r: Row) => debtAnnual({ kind: r.k as DebtKind, balance: Number(r.b) || 0, ratePct: Number(r.i) || 0, yearsLeft: Number(r.y) || 0 }, regJson.debtYears);
  const picked = () => store.rows.filter((r) => r.k);
  const incomplete = () => {
    if (!root.open) return null;
    const i = store.rows.findIndex((r) => r.k && calc(r).missing.length);
    return i < 0 ? null : `기존 대출 ${i + 1}의 ${calc(store.rows[i]).missing.join('·')} 칸을 채워 주세요.`;
  };
  const sync = () => {
    const rows = picked();
    if (!rows.length) { total.textContent = ''; return; }
    const v = Math.round(rows.reduce((s, r) => s + calc(r).annual, 0));
    const miss = incomplete();
    total.classList.toggle('warn', !!miss);
    total.textContent = miss ?? `1년 합계 ${manwon(v)} — 위 칸에 넣었어요.`;
    input.value = String(v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const field = (label: string, unit: string, value: string, decimal: boolean, on: (v: string) => void) => {
    const l = document.createElement('label');
    l.className = 'de-f';
    const t = document.createElement('span');
    t.textContent = label;
    const box = document.createElement('span');
    box.className = 'de-box';
    const n = document.createElement('input');
    n.type = 'text'; n.autocomplete = 'off'; n.inputMode = decimal ? 'decimal' : 'numeric';
    n.value = value && !decimal ? Number(value).toLocaleString('ko-KR') : value;
    const u = document.createElement('span');
    u.textContent = unit;
    box.append(n, u);
    l.append(t, box);
    n.addEventListener('input', (e) => {
      e.stopPropagation();
      if (decimal) { n.value = n.value.replace(/[^0-9.]/g, ''); on(n.value); return; }
      const d = n.value.replace(/\D/g, '').slice(0, 11);
      const f = d ? Number(d).toLocaleString('ko-KR') : '';
      if (f !== n.value) { n.value = f; n.setSelectionRange(f.length, f.length); }
      on(d);
    });
    return l;
  };

  const draw = (focus?: number) => {
    const last = store.rows[store.rows.length - 1];
    if (!last || (last.k && store.rows.length < MAX_ROWS)) store.rows.push({ k: '', b: '', i: '', y: '' });
    list.replaceChildren(...store.rows.map((r, idx) => {
      const box = document.createElement('fieldset');
      const lg = document.createElement('legend');
      lg.textContent = `기존 대출 ${idx + 1}`;
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `기존 대출 ${idx + 1} 종류`);
      sel.add(new Option('종류를 골라 주세요', ''));
      DEBT_KINDS.forEach((d) => sel.add(new Option(d.label, d.k)));
      sel.value = r.k;
      sel.addEventListener('change', () => {
        r.k = sel.value;
        const had = picked().length;
        if (!r.k) store.rows.splice(idx, 1);
        draw(r.k ? idx : undefined);
        if (!had) { input.value = '0'; input.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      box.append(lg, sel);
      const T = debtKind(r.k);
      if (T) {
        const how = document.createElement('p');
        how.className = 'de-how';
        const show = () => { const c = calc(r); how.textContent = c.missing.length ? '' : `DSR에 연 ${manwon(c.annual)}으로 잡혀요 (${c.how})`; sync(); };
        const pair = document.createElement('div');
        pair.className = 'de-pair';
        pair.append(field('금리', '%', r.i, true, (v) => { r.i = v; show(); }));
        if (T.mode === 'actual') pair.append(field('남은 기간', '년', r.y, true, (v) => { r.y = v; show(); }));
        box.append(field(T.k === 'minus' ? '약정 한도' : '남은 잔액', '원', r.b, false, (v) => { r.b = v; show(); }), pair, how);
        const c = calc(r);
        how.textContent = c.missing.length ? '' : `DSR에 연 ${manwon(c.annual)}으로 잡혀요 (${c.how})`;
      }
      return box;
    }));
    sync();
    if (focus !== undefined) list.children[focus]?.querySelector<HTMLInputElement>('input')?.focus();
  };
  // 처음 그릴 때는 이미 넣은 합계를 건드리지 않는다(고른 대출이 있을 때만 합계를 다시 넣음)
  draw();
  return { el: root, incomplete };
}
