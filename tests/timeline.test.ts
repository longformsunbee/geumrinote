import { describe, it, expect } from 'vitest';
import { datedStages, buildIcs, addDays, diffDays, isDateStr } from '../src/lib/timeline';
import tl from '../src/data/timeline.json';

describe('잔금 타임라인', () => {
  it('날짜 계산(월·윤년 경계)', () => {
    expect(addDays('2027-03-10', -100)).toBe('2026-11-30');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(diffDays('2026-12-04', '2027-03-14')).toBe(100);
    expect(isDateStr('2027-02-30')).toBe(false);
    expect(isDateStr('2027-02-28')).toBe(true);
  });
  it('단계 날짜와 현재 단계', () => {
    const s = datedStages(tl.stages, '2027-03-14', '2026-12-30');
    expect(s.map((x) => x.date)).toEqual(['2026-12-04', '2026-12-14', '2027-01-03', '2027-01-13', '2027-01-23', '2027-03-07', '2027-03-14']);
    expect(s.map((x) => x.state)).toEqual(['past', 'current', 'next', 'next', 'next', 'next', 'next']);
  });
  it('시작 전이면 현재 단계 없음', () => {
    const s = datedStages(tl.stages, '2027-12-01', '2026-12-04');
    expect(s.every((x) => x.state === 'next')).toBe(true);
  });
  it('.ics: 단계 수만큼 종일 일정, CRLF', () => {
    const s = datedStages(tl.stages, '2027-03-14', '2026-12-04');
    const ics = buildIcs(s, { stamp: '20261204T000000Z', note: tl.note });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(7);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270314');
    expect(ics).toContain('DTEND;VALUE=DATE:20270315');
    expect(ics).toContain('SUMMARY:[잔금 D-day] 잔금 및 소유권 이전');
    expect(ics).toContain('SUMMARY:[잔금 D-100] 잔금 계획 시작');
    expect(ics.split('\r\n').every((l) => !l.includes('\n'))).toBe(true);
    // 75바이트 넘는 줄 없음, 접은 줄을 펴면 원래 설명이 나온다
    const enc = new TextEncoder();
    expect(ics.split('\r\n').every((l) => enc.encode(l).length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, '')).toContain(`DESCRIPTION:자금 계획표를 만들고 자기자금·필요 대출액을 정리합니다.\\n${tl.note}`);
  });
});
