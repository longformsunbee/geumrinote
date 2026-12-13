// 금리 꿀팁 '공개 글 지문'. 운영자가 승인·숨김·요약 수정을 하면 값이 바뀐다.
// 빌드 때 /tips/stamp.json 으로 내보내고, 매시간 도는 .github/workflows/tips-refresh.yml 이
// Supabase 의 지금 공개 글로 같은 값을 만들어 비교한 뒤 다를 때만 사이트를 다시 올린다(설계안 5번: 1시간 안 반영).
// scripts/tips-changed.mjs 가 Node 로 바로 불러 쓰므로 다른 파일을 import 하지 않는다.
// 공감 수는 넣지 않는다(공감마다 다시 배포하지 않도록. 공감 수는 하루 1번 자동 배포 때 맞춰진다).

export interface StampRow { id: number; updated_at: string; summary: string | null }

/** 공개 글 (번호, 내용 수정 시각, 요약) 으로 만든 짧은 지문. 순서와 무관하다. */
export function tipsStamp(rows: readonly StampRow[]): string {
  const s = [...rows].sort((a, b) => a.id - b.id).map((r) => `${r.id}|${r.updated_at}|${r.summary ?? ''}`).join('\n');
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return `${rows.length}-${h.toString(16).padStart(8, '0')}`;
}

/** 지문 비교에 쓰는 Supabase REST 조회 칸 */
export const STAMP_SELECT = 'id,updated_at,summary';
