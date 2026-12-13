// '이번 주 체감은?' 투표 DB(supabase/rate_weekly_poll.sql)를 테스트용 Postgres(PGlite)에 올려
// 한 브라우저 한 표, 바꾸기·취소, 기간 제한, 도배 방지, 직접 쓰기·읽기 금지를 확인한다.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const raw = import.meta.glob<string>(['/supabase/rate_weekly_poll.sql', '/tests/fixtures/supabase-stub.sql'], { query: '?raw', import: 'default', eager: true });
const STUB = raw['/tests/fixtures/supabase-stub.sql'];
const SQL = raw['/supabase/rate_weekly_poll.sql'];

let db: PGlite;
const asRoot = async (sql: string, params: unknown[] = []) => {
  await db.exec('reset role;');
  return db.query<Record<string, unknown>>(sql, params);
};
const asAnon = async (sql: string, params: unknown[] = []) => {
  await db.exec('reset role; set role anon;');
  try {
    return await db.query<Record<string, unknown>>(sql, params);
  } finally {
    await db.exec('reset role;');
  }
};

let seq = 0;
const client = () => {
  seq += 1;
  return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
};
/** 한국 날짜 기준 n일 전 호 번호 */
const ago = (n: number) => {
  const d = new Date(Date.now() + 9 * 3600_000 - n * 86400_000);
  return d.toISOString().slice(0, 10);
};
type Res = { up: number; same: number; down: number };
const vote = async (issue: string, c: string, choice: string | null) =>
  (await asAnon('select public.rate_weekly_vote($1, $2::uuid, $3) as r', [issue, c, choice])).rows[0].r as Res;
const counts = async (issue: string) =>
  ((await asAnon('select up, same, down from public.rate_weekly_vote_counts where issue = $1', [issue])).rows[0] ?? { up: 0, same: 0, down: 0 }) as Res;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(SQL);
  await db.exec(SQL); // 두 번 실행해도 오류가 나지 않아야 한다
}, 60_000);

describe('이번 주 체감 투표', () => {
  it('투표하면 고른 칸이 오르고, 같은 브라우저가 다시 골라도 한 표만 센다', async () => {
    const w = ago(1), a = client();
    expect(await vote(w, a, 'up')).toEqual({ up: 1, same: 0, down: 0 });
    expect(await vote(w, a, 'up')).toEqual({ up: 1, same: 0, down: 0 });
    expect(await vote(w, client(), 'same')).toEqual({ up: 1, same: 1, down: 0 });
    expect(await counts(w)).toEqual({ up: 1, same: 1, down: 0 });
  });
  it('다른 것을 고르면 옮겨지고, 취소하면 빠진다', async () => {
    const w = ago(2), a = client();
    await vote(w, a, 'up');
    expect(await vote(w, a, 'down')).toEqual({ up: 0, same: 0, down: 1 });
    expect(await vote(w, a, null)).toEqual({ up: 0, same: 0, down: 0 });
    expect(await vote(w, client(), null)).toEqual({ up: 0, same: 0, down: 0 });
  });
  it('형식이 틀린 주·선택지는 받지 않는다', async () => {
    for (const bad of ['2026-1-08', 'abc', "2026-12-08'; drop table x", '2026-13-45']) {
      await expect(vote(bad, client(), 'up')).rejects.toThrow('투표할 주가 올바르지 않아요');
    }
    await expect(vote(ago(0), client(), 'maybe')).rejects.toThrow('잠시 후 다시');
  });
  it('최근 14일 안의 호에만 투표할 수 있다', async () => {
    expect((await vote(ago(14), client(), 'up')).up).toBe(1);
    await expect(vote(ago(15), client(), 'up')).rejects.toThrow('마감');
    await expect(vote(ago(-3), client(), 'up')).rejects.toThrow('마감');
  });
  it('한 호에 10분 동안 새 투표는 60개까지만', async () => {
    const w = ago(3);
    for (let i = 0; i < 60; i += 1) await vote(w, client(), 'same');
    await expect(vote(w, client(), 'same')).rejects.toThrow('잠시 후 다시');
    await asRoot(`update public.rate_weekly_votes set created_at = now() - interval '11 minutes' where issue = $1`, [w]);
    expect((await vote(w, client(), 'same')).same).toBe(61);
  });
  it('한 브라우저는 하루 새 투표 10개까지만', async () => {
    const a = client();
    for (let i = 4; i < 14; i += 1) await vote(ago(i), a, 'down');
    await expect(vote(ago(0), a, 'down')).rejects.toThrow('잠시 후 다시');
  });
  it('손님은 표에 직접 쓰거나 누가 투표했는지 읽을 수 없고, 결과 표는 고칠 수 없다', async () => {
    await expect(asAnon(`insert into public.rate_weekly_votes (issue, client_id, choice) values ($1, $2::uuid, 'up')`, [ago(1), client()])).rejects.toThrow();
    await expect(asAnon('select * from public.rate_weekly_votes')).rejects.toThrow();
    await expect(asAnon(`update public.rate_weekly_vote_counts set up = 9999`)).rejects.toThrow();
    await expect(asAnon(`insert into public.rate_weekly_vote_counts (issue, up) values ('2000-01-01', 500)`)).rejects.toThrow();
    expect(await counts(ago(1))).toEqual({ up: 1, same: 1, down: 0 });
  });
});
