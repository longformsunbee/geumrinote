// '나도 이 금리 받았어요' 화면 계산 확인
import { describe, it, expect } from 'vitest';
import { rangeLabel, receivedMonths, checkReceived, RECEIVED_PRODUCTS, RECEIVED_SHOW_MIN } from '../src/lib/received';
import bankRates from '../src/data/bank-rates.json';

const sql = Object.values(import.meta.glob<string>('/supabase/rate_received.sql', { query: '?raw', import: 'default', eager: true }))[0];
const NOW = new Date('2026-12-13T05:00:00Z');

describe('나도 이 금리 받았어요', () => {
  it('상품은 금리비교 표의 상품과 같고, DB와 같은 금리 범위를 쓴다', () => {
    expect(RECEIVED_PRODUCTS.map((p) => p.v)).toEqual(bankRates.products.map((p) => p.key));
    expect(sql).toContain("product in ('mortgage', 'jeonse', 'credit')");
    expect(sql).toContain('rate between 1.5 and 12');
    expect(sql).toContain('rate between 3 and 20');
    expect(sql).toContain(`having count(*) >= ${RECEIVED_SHOW_MIN}`);
  });
  it('범위 글자', () => {
    expect(rangeLabel(4.2, 4.4)).toBe('4.20~4.40%');
    expect(rangeLabel(4.2, 4.2)).toBe('4.20%');
  });
  it('받은 달은 이번 달부터 12개', () => {
    const m = receivedMonths(NOW);
    expect(m).toHaveLength(12);
    expect(m[0]).toEqual({ v: '2026-12-01', label: '2026년 12월' });
    expect(m[11]).toEqual({ v: '2026-01-01', label: '2026년 1월' });
  });
  it('입력 검사', () => {
    const banks = ['신한은행'];
    expect(checkReceived({ product: 'mortgage', bank: '신한은행', rate: '4.25', month: '2026-11-01' }, banks, NOW)).toEqual([]);
    expect(checkReceived({ product: 'mortgage', bank: '신한은행', rate: '0.9', month: '2026-11-01' }, banks, NOW)).toEqual(['주택담보대출 금리는 1.5~12% 안에서 적어 주세요.']);
    expect(checkReceived({ product: 'credit', bank: '신한은행', rate: '4,2', month: '2026-11-01' }, banks, NOW)[0]).toContain('숫자로');
    expect(checkReceived({ product: 'x', bank: '없는', rate: '', month: '2025-01-01' }, banks, NOW)).toHaveLength(4);
  });
});
