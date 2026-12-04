// 잔금 타임라인 (GUIDE 9-8): 잔금일에서 역산한 단계 날짜 + .ics 내보내기. 날짜는 "YYYY-MM-DD" 문자열(현지 날짜)로만 다룬다.

export interface Stage { id: string; offset: number; title: string; detail: string }
export interface DatedStage extends Stage { date: string; state: 'past' | 'current' | 'next' }

const toUTC = (d: string) => { const [y, m, day] = d.split('-').map(Number); return Date.UTC(y, m - 1, day); };
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromUTC(toUTC(d) + n * 86400000);
export const diffDays = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
export const isDateStr = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) && fromUTC(toUTC(s)) === s;

/** 단계마다 날짜와 상태. current = 오늘 기준 이미 시작했고 다음 단계는 아직인 단계 */
export function datedStages(stages: Stage[], balanceDate: string, today: string): DatedStage[] {
  const sorted = [...stages].sort((a, b) => a.offset - b.offset);
  const dated = sorted.map((s) => ({ ...s, date: addDays(balanceDate, s.offset) }));
  let cur = -1;
  dated.forEach((s, i) => { if (s.date <= today) cur = i; });
  return dated.map((s, i) => ({ ...s, state: i < cur ? 'past' : i === cur ? 'current' : 'next' }));
}

/** 오늘(현지 날짜) "YYYY-MM-DD" */
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** 남은 일수 → "D-12" / "D-day" / "D+3" */
export const dLabel = (left: number) => (left === 0 ? 'D-day' : left > 0 ? `D-${left}` : `D+${-left}`);
/** 단계 오프셋 → "D-100" / "D-day" */
export const offsetLabel = (offset: number) => (offset === 0 ? 'D-day' : `D${offset}`);
const WD = ['일', '월', '화', '수', '목', '금', '토'];
/** "2027-03-31" → "2027년 3월 31일 (수)" */
export const koDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일 (${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`; };
/** 게이지 채움 비율(0~1): 준비 기간(span일) 중 지나간 비율 */
export const gaugeFraction = (left: number, span: number) => (span <= 0 ? 1 : Math.min(1, Math.max(0, (span - left) / span)));
/** 준비 기간 = 가장 이른 단계까지의 일수(기본 100일) */
export const spanOf = (stages: Stage[]) => Math.max(0, -Math.min(0, ...stages.map((s) => s.offset)));

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = (d: string) => d.replaceAll('-', '');

/** RFC 5545 종일 일정 .ics 텍스트 (줄바꿈 CRLF) */
export function buildIcs(stages: DatedStage[], opts: { stamp: string; note: string }): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//geumrinote//balance-timeline//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const s of stages) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}-${compact(s.date)}@geumrinote`,
      `DTSTAMP:${opts.stamp}`,
      `DTSTART;VALUE=DATE:${compact(s.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(s.date, 1))}`,
      `SUMMARY:${esc(`[잔금 ${s.offset === 0 ? 'D-day' : `D${s.offset}`}] ${s.title}`)}`,
      `DESCRIPTION:${esc(`${s.detail}\n${opts.note}`)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** RFC 5545 3.1: 한 줄 75바이트를 넘으면 CRLF + 공백으로 접는다(한글 글자 중간에서 자르지 않음) */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // 이어지는 줄은 맨 앞 공백 1바이트
    if (bytes + b > limit) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
