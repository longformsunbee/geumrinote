// 상품 랜딩 "대표 수치" (GUIDE 9-4 ③): 이미 있는 공시 데이터에서만 만든다. 값이 없으면 카드를 만들지 않는다.
import { bankRates, indicators, fmtDateDot, nextOf, type Product } from './data';

export type KeyNumberId = 'mortgage' | 'jeonse' | 'credit' | 'cofix' | 'base';
export interface KeyNumber {
  id: KeyNumberId;
  label: string;
  value: string;
  detail: string;
  source: string;
  sourceHref?: string;
  date: string;
  dateLabel: string;
  next: string | null;
  href: string; // 사이트 안 경로
}

function rangeOf(p: Product) {
  const vals = p.banks.map((b) => b.rates.avg).filter((v): v is number => v !== null);
  if (!vals.length) return null;
  return { min: Math.min(...vals), max: Math.max(...vals), n: vals.length, none: p.banks.length - vals.length };
}

export function keyNumber(id: KeyNumberId): KeyNumber | null {
  if (id === 'mortgage' || id === 'jeonse' || id === 'credit') {
    const p = bankRates.products.find((x) => x.key === id);
    const r = p && rangeOf(p);
    if (!p || !r) return null;
    return {
      id, label: `${p.title} 은행 평균금리 범위`,
      value: `${r.min.toFixed(2)}% ~ ${r.max.toFixed(2)}%`,
      detail: `${r.n}개 은행 · ${bankRates.basis}${r.none ? ` · 취급 없음 ${r.none}곳` : ''}`,
      source: '은행연합회 가계대출금리 비교공시', sourceHref: bankRates.sourceUrl,
      date: fmtDateDot(bankRates.disclosedAt), dateLabel: '공시', next: nextOf('kfb'),
      href: id === 'mortgage' ? 'rates/' : `rates/?p=${id}`,
    };
  }
  const ind = indicators.items.find((i) => i.id === (id === 'cofix' ? 'cofix_new' : 'base'));
  if (!ind || ind.value === null) return null;
  return {
    id, label: ind.name, value: `${ind.value.toFixed(2)}%`,
    detail: id === 'cofix' ? '신규 변동금리 대출의 기준이 되는 지표' : '시중 금리의 출발점이 되는 정책금리',
    source: ind.source, sourceHref: ind.sourceUrl,
    date: ind.announcedAt ? fmtDateDot(ind.announcedAt) : fmtDateDot(indicators.checkedAt),
    dateLabel: id === 'base' ? '결정일' : '공시일', next: id === 'cofix' ? nextOf('cofix') : null,
    href: 'rates/indicators/',
  };
}
