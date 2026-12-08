// /rates/weekly/ 주간 금리 브리핑. 데이터: src/data/weekly.json (매주 한 호씩 앞에 추가).
// 지표 값은 공시 사이트에서 확인한 값만 쓰고, 해설 문장은 그 값의 변화만 설명한다(전망·권유 없음).
import weeklyJson from '../data/weekly.json';

export interface Point { date: string; value: number }
export interface WeeklyIndicator {
  id: string; name: string; unit: '%';
  prev: number | null; prevDate: string | null;
  curr: number | null; currDate: string | null;
  /** 이 지표에 연동되는 대출 */
  links: string;
  source: string; sourceUrl: string;
}
export interface ScheduleItem { date: string; title: string; desc: string }
export interface Issue {
  id: string; weekFrom: string; weekTo: string; publishedAt: string;
  headline: string; summary: string;
  indicators: WeeklyIndicator[];
  series: { name: string; note: string; points: Point[] };
  points: { title: string; body: string }[];
  schedule: ScheduleItem[];
  tip: string;
}
export const issues = (weeklyJson as { issues: Issue[] }).issues;
export const latest = issues[0];

/** 변화폭(%p, 소수 둘째 자리까지 반올림). 값이 없으면 null */
export function delta(i: Pick<WeeklyIndicator, 'prev' | 'curr'>): number | null {
  if (i.prev === null || i.curr === null) return null;
  return Math.round((i.curr - i.prev) * 1000) / 1000;
}
export function deltaLabel(d: number | null): string {
  if (d === null) return '확인 중';
  if (d === 0) return '변동 없음';
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(Math.round(Math.abs(d) * 1000) % 10 === 0 ? 2 : 3)}%p`;
}

/** 꺾은선 SVG 좌표: 값 범위를 위아래 여백과 함께 0~h로 맞춘다 */
export function linePath(points: Point[], w: number, h: number, pad = 12): { d: string; xy: [number, number][]; min: number; max: number } {
  const vs = points.map((p) => p.value);
  const min = Math.min(...vs), max = Math.max(...vs);
  const span = max - min || 0.01;
  const xy = points.map((p, i): [number, number] => [
    points.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (points.length - 1),
    pad + ((max - p.value) * (h - pad * 2)) / span,
  ]);
  return { d: xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '), xy, min, max };
}

const WD = ['일', '월', '화', '수', '목', '금', '토'];
export function md(s: string, withDay = false): string {
  const [y, m, d] = s.split('-').map(Number);
  const base = `${m}.${String(d).padStart(2, '0')}`;
  return withDay ? `${base}(${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})` : base;
}

