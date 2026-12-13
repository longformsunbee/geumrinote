// '나도 이 금리 받았어요' DB(supabase/rate_received.sql)를 테스트용 Postgres(PGlite)에 올려
// 로그인한 사람만 남기기, 한 사람 한 개, 남의 값 못 보기, 5개 이상일 때만 가운데 절반 범위, 탈퇴 시 삭제를 확인한다.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import bankRates from '../src/data/bank-rates.json';

const raw = import.meta.glob<string>(['/supabase/rate_received.sql', '/tests/fixtures/*.sql'], { query: '?raw', import: 'default', eager: true });
const STUB = raw['/tests/fixtures/supabase-stub.sql'];
const APT = raw['/tests/fixtures/aptgonggam-schema.sql'];
const SQL = raw['/supabase/rate_received.sql'];

const ADMIN = '00000000-0000-4000-8000-000000000001';
const U = (i: number) => `00000000-0000-4000-8000-${String(100 + i).padStart(12, '0')}`;

let db: PGlite;
const asRoot = async (sql: string, params: unknown[] = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  return db.query<Record<string, unknown>>(sql, params);
};
const as = async (uid: string | null, sql: string, params: unknown[] = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await db.query<Record<string, unknown>>(sql, params);
  } finally {
    await db.exec('reset role;');
  }
};
/** 한국 기준 이번 달에서 n달 전 1일 */
const month = (n = 0) => {
  const d = new Date(Date.now() + 9 * 3600_000);
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1));
  return m.toISOString().slice(0, 10);
};
const save = (uid: string | null, product: string, bank: string, rate: number, m = month()) =>
  as(uid, 'select public.rate_received_save($1, $2, $3, $4::date)', [product, bank, rate, m]);
const ranges = async () =>
  (await as(null, 'select product, bank, n, lo::float as lo, hi::float as hi from public.rate_received_ranges() order by product, bank')).rows;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(APT);
  await db.exec(SQL);
  await db.exec(SQL); // 두 번 실행해도 오류가 나지 않아야 한다
  for (const id of [ADMIN, ...Array.from({ length: 20 }, (_, i) => U(i))]) await asRoot('insert into auth.users (id) values ($1)', [id]);
  await asRoot(`update public.profiles set role = 'admin' where id = $1`, [ADMIN]);
}, 60_000);

describe('나도 이 금리 받았어요', () => {
  it('은행 목록이 금리비교 표의 은행과 같다', () => {
    const names = new Set(bankRates.products.flatMap((p) => p.banks.map((b) => b.name)));
    for (const n of names) expect(SQL).toContain(`'${n}'`);
    const inSql = SQL.match(/bank in \(([\s\S]*?)\)\)/)![1].match(/'([^']+)'/g)!.map((s) => s.slice(1, -1));
    expect(new Set(inSql)).toEqual(names);
  });
  it('로그인하지 않으면 남길 수 없다', async () => {
    await expect(save(null, 'mortgage', '신한은행', 4.2)).rejects.toThrow();
  });
  it('한 사람이 같은 상품·은행에 다시 남기면 고쳐진다', async () => {
    await save(U(0), 'mortgage', '신한은행', 4.2);
    await save(U(0), 'mortgage', '신한은행', 4.1);
    const r = (await as(U(0), 'select rate::float as rate from public.rate_received')).rows;
    expect(r).toEqual([{ rate: 4.1 }]);
  });
  it('남의 값은 볼 수 없고, 표에 직접 넣을 수 없다', async () => {
    expect((await as(U(1), 'select * from public.rate_received')).rows).toEqual([]);
    await expect(as(null, 'select * from public.rate_received')).rejects.toThrow();
    await expect(as(U(1), `insert into public.rate_received (user_id, product, bank, rate, got_month) values ($1, 'mortgage', '신한은행', 1.6, $2::date)`, [U(1), month()])).rejects.toThrow();
    await expect(as(U(1), `update public.rate_received set rate = 1.6`)).rejects.toThrow();
  });
  it('말이 안 되는 금리·은행·달은 받지 않는다', async () => {
    await expect(save(U(2), 'mortgage', '신한은행', 0.9)).rejects.toThrow('다시 확인');
    await expect(save(U(2), 'credit', '신한은행', 2.5)).rejects.toThrow('다시 확인');
    await expect(save(U(2), 'mortgage', '없는은행', 4.2)).rejects.toThrow('다시 확인');
    await expect(save(U(2), 'policy', '신한은행', 4.2)).rejects.toThrow('다시 확인');
    await expect(save(U(2), 'mortgage', '신한은행', 4.2, '1979-12-01')).rejects.toThrow('1980년 1월부터');
    await expect(save(U(2), 'mortgage', '신한은행', 4.2, month(-1))).rejects.toThrow('1980년 1월부터');
    await expect(save(U(2), 'mortgage', '신한은행', 4.2, '2026-11-15')).rejects.toThrow('1980년 1월부터');
    expect((await save(U(2), 'mortgage', '신한은행', 4.2, month(11))).rows.length).toBe(1);
  });
  it('5개가 되기 전에는 사이트에 아무것도 보이지 않는다', async () => {
    expect(await ranges()).toEqual([]);
  });
  it('5개 이상이면 가운데 절반 범위와 개수만 보인다', async () => {
    // 신한은행 주담대: 4.1(U0), 4.2(U2) + 3개 = 5개
    await save(U(3), 'mortgage', '신한은행', 4.3);
    await save(U(4), 'mortgage', '신한은행', 4.4);
    await save(U(5), 'mortgage', '신한은행', 9.9); // 튀는 값
    expect(await ranges()).toEqual([{ product: 'mortgage', bank: '신한은행', n: 5, lo: 4.2, hi: 4.4 }]);
  });
  it('12개월이 지난 값은 범위에서 빠진다', async () => {
    await asRoot(`update public.rate_received set got_month = (got_month - interval '13 months')::date where user_id = $1`, [U(5)]);
    expect(await ranges()).toEqual([]);
    // 1980년대 값도 남길 수는 있지만, 범위에는 들어가지 않는다
    await save(U(5), 'mortgage', '신한은행', 4.25, '1985-06-01');
    expect(await ranges()).toEqual([]);
  });
  it('본인은 지울 수 있고 남의 것은 못 지운다', async () => {
    await save(U(6), 'jeonse', '하나은행', 3.9);
    await as(U(7), 'delete from public.rate_received');
    expect((await as(U(6), 'select count(*)::int as n from public.rate_received')).rows[0].n).toBe(1);
    await as(U(6), 'delete from public.rate_received');
    expect((await as(U(6), 'select count(*)::int as n from public.rate_received')).rows[0].n).toBe(0);
  });
  it('한 사람은 10개까지만 남긴다', async () => {
    const banks = ['KB국민은행', '신한은행', '하나은행', '우리은행', 'NH농협은행', 'IBK기업은행', 'SC제일은행', 'Sh수협은행', 'iM뱅크', 'BNK부산은행', '광주은행'];
    for (const b of banks.slice(0, 10)) await save(U(8), 'credit', b, 6.5);
    await expect(save(U(8), 'credit', banks[10], 6.5)).rejects.toThrow('10개까지');
    await save(U(8), 'credit', banks[0], 6.4); // 이미 있는 것은 고칠 수 있다
  });
  it('탈퇴하면 함께 지워진다', async () => {
    await save(U(9), 'jeonse', '우리은행', 3.7);
    await asRoot('delete from auth.users where id = $1', [U(9)]);
    expect((await asRoot('select count(*)::int as n from public.rate_received where user_id = $1', [U(9)])).rows[0].n).toBe(0);
  });
  it('운영진 요약은 운영진만 본다', async () => {
    await expect(as(U(1), 'select * from public.admin_rate_received_summary()')).rejects.toThrow('운영진만');
    const r = (await as(ADMIN, 'select product, bank, n, lo from public.admin_rate_received_summary()')).rows;
    expect(r.length).toBeGreaterThan(0);
    // 5명이 안 된 곳은 운영진에게도 범위가 보이지 않는다
    expect(r.filter((x) => Number(x.n) < 5).every((x) => x.lo === null)).toBe(true);
  });
});
