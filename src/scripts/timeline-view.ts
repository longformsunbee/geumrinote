// 잔금 타임라인 공통 화면 (GUIDE 9-8, 8-3 Timeline · Gauge).
// 계산기 · 잔금대출 위젯 · 조건 입력 결과 · 홈 카드가 같은 모습으로 그린다. 스타일은 src/styles/timeline.css (.tlv)
import { datedStages, buildIcs, diffDays, dLabel, offsetLabel, koDate, gaugeFraction, spanOf, type Stage, type DatedStage } from '../lib/timeline';
import tl from '../data/timeline.json';

export const STAGES = tl.stages as Stage[];
export const NOTE = tl.note;
export const SPAN = spanOf(STAGES);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** 원형 게이지(SVG): 가운데에 남은 일수. 그림은 장식이므로 읽기 프로그램에는 숨기고 글자로 따로 알린다 */
export function gaugeSvg(left: number, span = SPAN): string {
  const done = gaugeFraction(left, span);
  const R = 42, C = 2 * Math.PI * R;
  const mid = left < 0 ? '지남' : left === 0 ? '오늘' : `${left}일`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="${R}" class="tlv-track"/>`
    + `<circle cx="50" cy="50" r="${R}" transform="rotate(-90 50 50)" class="tlv-fill" stroke-dasharray="${(C * done).toFixed(1)} ${C.toFixed(1)}"/>`
    + `<text x="50" y="45" text-anchor="middle" class="tlv-g1">${left < 0 ? '잔금일' : '남은 날'}</text><text x="50" y="63" text-anchor="middle" class="tlv-g2">${mid}</text></svg>`;
}

/** 지금 상황 한 줄 */
export function statusText(stages: DatedStage[], left: number): string {
  if (left < 0) return `잔금일이 ${-left}일 지났습니다.`;
  const cur = stages.find((s) => s.state === 'current');
  if (!cur) return `아직 준비 시작 전입니다. ${offsetLabel(stages[0].offset)}(${koDate(stages[0].date)})부터 시작하세요.`;
  return `지금 할 일: ${cur.title}`;
}

/** 단계 목록. detail: 'all' = 모든 단계 설명, 'current' = 지금 단계만 설명 */
export function stageList(stages: DatedStage[], today: string, detail: 'all' | 'current' = 'all'): string {
  return `<ol class="tlv-list">${stages.map((s) => {
    const dd = diffDays(today, s.date);
    const now = s.state === 'current';
    const tag = now ? '<span class="tlv-now">지금 단계</span>' : s.state === 'past' ? '<span class="sr">(지난 단계)</span>' : '';
    const showDetail = detail === 'all' || now;
    return `<li class="tlv-${s.state}"${now ? ' aria-current="step"' : ''}><div class="tlv-when"><b class="num">${offsetLabel(s.offset)}</b><span class="num">${koDate(s.date)}</span></div>`
      + `<div class="tlv-what"><b>${esc(s.title)}</b> ${tag}${showDetail ? `<p>${esc(s.detail)}</p>` : ''}<span class="tlv-left num">${dd > 0 ? `${dd}일 남음` : dd === 0 ? '오늘' : `${-dd}일 지남`}</span></div></li>`;
  }).join('')}</ol>`;
}

/** 게이지 + D-day + 상황 한 줄 (머리 부분) */
export function head(stages: DatedStage[], date: string, left: number): string {
  return `<div class="tlv-top"><div class="tlv-gauge">${gaugeSvg(left)}</div><div><p class="tlv-big num">${dLabel(left)}</p>`
    + `<p class="tlv-sub">잔금일 ${koDate(date)}</p><p class="tlv-status">${esc(statusText(stages, left))}</p></div></div>`;
}

export const stagesFor = (date: string, today: string) => datedStages(STAGES, date, today);

/** .ics 파일 내려받기. 담은 일정 수를 돌려준다 */
export function downloadIcs(stages: DatedStage[], date: string): number {
  if (!stages.length) return 0;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = buildIcs(stages, { stamp, note: NOTE });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `잔금일정_${date.replaceAll('-', '')}.ics`;
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return stages.length;
}
export const icsDoneText = (n: number) => `일정 ${n}개를 담은 캘린더 파일을 내려받았습니다. 휴대폰·PC 캘린더에서 열면 추가됩니다.`;
