// 데이터 갱신 누락 경고 (GUIDE Phase 10, docs/OPERATIONS.md).
// 빌드·개발 서버를 켤 때 astro.config.mjs가 이 함수를 불러 경고를 찍는다(빌드는 멈추지 않음).
// 날짜는 모두 "YYYY-MM-DD"(또는 "YYYY-MM") 문자열이라 문자열 비교로 앞뒤를 판단한다.

export interface FreshnessInput {
  meta: { checkedAt: string; nextDisclosures: { id: string; name: string; date: string }[] };
  bankRates: { disclosedAt: string; nextDisclosure: string };
  indicators: { checkedAt: string };
  policy: { checkedAt: string };
  regulation: { checkedAt: string; stress: Record<string, { value: number | null; validUntil: string | null; note: string }> };
}

/** 확인일이 이 일수보다 오래되면 다시 확인하라고 알린다 */
export const MAX_AGE_DAYS = { indicators: 45, policy: 90, regulation: 120 } as const;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function freshnessWarnings(d: FreshnessInput, today: string): string[] {
  const w: string[] = [];
  for (const n of d.meta.nextDisclosures) {
    if (n.date < today) w.push(`${n.name} 예정일(${n.date})이 지났습니다 → 새 공시값을 확인해 JSON을 고치고 meta.json의 다음 공시일을 바꾸세요.`);
  }
  if (d.bankRates.nextDisclosure < today) w.push(`bank-rates.json 다음 공시일(${d.bankRates.nextDisclosure})이 지났습니다 → 은행연합회 새 공시로 갱신하세요.`);
  for (const [k, v] of Object.entries(d.regulation.stress)) {
    if (v.validUntil && v.validUntil < today) w.push(`regulation.json 스트레스 금리 "${k}"(${v.note})의 유효기간 ${v.validUntil}이 지났습니다. 계산기는 이 값을 쓰지 않고 "확인 필요"로 둡니다 → 새 발표값으로 갱신하세요.`);
  }
  const age: [keyof typeof MAX_AGE_DAYS, string, string][] = [
    ['indicators', 'indicators.json(기준금리·코픽스)', d.indicators.checkedAt],
    ['policy', 'policy-loans.json(정책대출)', d.policy.checkedAt],
    ['regulation', 'regulation.json(대출 규제)', d.regulation.checkedAt],
  ];
  for (const [key, label, at] of age) {
    const days = daysBetween(at, today);
    if (days > MAX_AGE_DAYS[key]) w.push(`${label} 확인일(${at})이 ${days}일 지났습니다 → 공식 사이트에서 다시 확인하고 checkedAt을 바꾸세요.`);
  }
  return w;
}

/** 같은 공시일이 두 파일에 있다: 서로 다르면 화면마다 다른 날짜가 나온다 */
export function consistencyErrors(d: Pick<FreshnessInput, 'meta' | 'bankRates'>): string[] {
  const e: string[] = [];
  const kfb = d.meta.nextDisclosures.find((n) => n.id === 'kfb');
  if (!kfb) e.push('meta.json에 kfb(은행연합회) 다음 공시일이 없습니다.');
  else if (kfb.date !== d.bankRates.nextDisclosure) e.push(`다음 공시일 불일치: meta.json kfb ${kfb.date} ≠ bank-rates.json ${d.bankRates.nextDisclosure}`);
  if (!d.meta.nextDisclosures.some((n) => n.id === 'cofix')) e.push('meta.json에 cofix 다음 공시일이 없습니다.');
  return e;
}

/** 로컬(한국) 날짜 "YYYY-MM-DD" */
export const localToday = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
