// 계산기 빠른 입력 버튼 (GUIDE 15장 Phase 3 지시: +100만/+1,000만/+1억, 기간 버튼)
export const MONEY_CHIPS = [
  { label: '+100만', add: 1_000_000, aria: '100만원 더하기' },
  { label: '+1,000만', add: 10_000_000, aria: '1,000만원 더하기' },
  { label: '+1억', add: 100_000_000, aria: '1억원 더하기' },
  { label: '지우기', set: 0, aria: '금액 지우기' },
];
export const YEAR_CHIPS = [
  { label: '+1년', add: 1 },
  { label: '10년', set: 10 },
  { label: '20년', set: 20 },
  { label: '30년', set: 30 },
  { label: '40년', set: 40 },
];
