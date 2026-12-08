// 최근 12개월 청약 단지의 중도금 납부일(입주자모집공고문 납부표 그대로).
// scripts/fetch-interim-schedule.py 로 갱신. 일정을 찾지 못한 단지는 first 가 null.
import json from '../data/apply-interim.json';

export interface InterimSchedule { name: string; first: string | null; dates: string[]; ratio: number | null; check: string | null }
const data = json as { checkedAt: string | null; source: string; items: Record<string, InterimSchedule> };
export const interimSchedule = data;

/** 1회차 중도금 납부일(YYYY-MM-DD). 모르면 null */
export const interimFirst = (id: string): string | null => data.items[id]?.first ?? null;
