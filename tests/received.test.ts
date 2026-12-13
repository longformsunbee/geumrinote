// '나도 이 금리 받았어요' 화면 계산 확인
import { describe, it, expect } from 'vitest';
import { rangeLabel, receivedYears, receivedMonthsOf, monthValue, isReceivedMonth, checkReceived, RECEIVED_PRODUCTS, RECEIVED_SHOW_MIN } from '../src/lib/received';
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
  it('받은 해는 1980년부터 올해까지, 해가 바뀌면 저절로 늘어난다', () => {
    const y = receivedYears(NOW);
    expect(y[0]).toBe(2026);
    expect(y[y.length - 1]).toBe(1980);
    expect(y).toHaveLength(47);
    expect(receivedYears(new Date('2027-01-01T00:00:00+09:00'))[0]).toBe(2027);
    expect(receivedYears(new Date('2026-12-31T23:59:00+09:00'))[0]).toBe(2026);
  });
  it('올해는 이번 달까지, 지난해는 12달', () => {
    expect(receivedMonthsOf(2026, NOW)).toHaveLength(12);
    expect(receivedMonthsOf(2026, new Date('2026-03-10T12:00:00+09:00'))).toEqual([1, 2, 3]);
    expect(receivedMonthsOf(1980, NOW)).toHaveLength(12);
    expect(receivedMonthsOf(1979, NOW)).toEqual([]);
    expect(receivedMonthsOf(2027, NOW)).toEqual([]);
    expect(monthValue(1995, 7)).toBe('1995-07-01');
    expect(isReceivedMonth('1980-01-01', NOW)).toBe(true);
    expect(isReceivedMonth('1979-12-01', NOW)).toBe(false);
    expect(isReceivedMonth('2027-01-01', NOW)).toBe(false);
    expect(isReceivedMonth('2026-11-15', NOW)).toBe(false);
  });
  it('입력 검사', () => {
    const banks = ['신한은행'];
    expect(checkReceived({ product: 'mortgage', bank: '신한은행', rate: '4.25', month: '2026-11-01' }, banks, NOW)).toEqual([]);
    expect(checkReceived({ product: 'mortgage', bank: '신한은행', rate: '0.9', month: '2026-11-01' }, banks, NOW)).toEqual(['주택담보대출 금리는 1.5~12% 안에서 적어 주세요.']);
    expect(checkReceived({ product: 'credit', bank: '신한은행', rate: '4,2', month: '2026-11-01' }, banks, NOW)[0]).toContain('숫자로');
    expect(checkReceived({ product: 'x', bank: '없는', rate: '', month: '1979-12-01' }, banks, NOW)).toHaveLength(4);
    expect(checkReceived({ product: 'mortgage', bank: '신한은행', rate: '4.25', month: '1998-05-01' }, banks, NOW)).toEqual([]);
  });
});
