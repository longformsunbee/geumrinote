// '같이 기다려요' 브라우저 알림 DB(supabase/rate_push.sql)를 테스트용 Postgres(PGlite)에 올려
// 신청·설정·끄기, 표 직접 접근 막기, 목표 금리 검사, 함께 기다리는 수(5명부터), 운영자만 보내기, 특판 안내장 보기 규칙을 확인한다.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import bankRates from '../src/data/bank-rates.json';
import { PUSH_TOPICS, PUSH_REGIONS, PUSH_INSTITUTIONS } from '../src/lib/push';

const raw = import.meta.glob<string>(['/supabase/rate_push.sql', '/tests/fixtures/*.sql'], { query: '?raw', import: 'default', eager: true });
const STUB = raw['/tests/fixtures/supabase-stub.sql'];
const APT = raw['/tests/fixtures/aptgonggam-schema.sql'];
const SQL = raw['/supabase/rate_push.sql'];

const ADMIN = '00000000-0000-4000-8000-000000000001';
const USER = '00000000-0000-4000-8000-000000000101';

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
const EP = (i: number) => `https://fcm.googleapis.com/fcm/send/test-${i}`;
const KEY = 'B'.repeat(87), AUTH = 'a'.repeat(22);
const save = (i: number, topics: string[], regions: string[] = [], targets: unknown[] = []) =>
  as(null, 'select public.rate_push_save($1, $2, $3, $4::text[], $5::text[], $6::jsonb)', [EP(i), KEY, AUTH, topics, regions, JSON.stringify(targets)]);
const get = async (i: number) => (await as(null, 'select public.rate_push_get($1) as s', [EP(i)])).rows[0].s as Record<string, unknown> | null;
const counts = async () => Object.fromEntries((await as(null, 'select topic, n from public.rate_push_counts()')).rows.map((r) => [r.topic, r.n]));

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(APT);
  await db.exec(SQL);
  await db.exec(SQL); // 두 번 실행해도 오류가 나지 않아야 한다
  for (const id of [ADMIN, USER]) await asRoot('insert into auth.users (id) values ($1)', [id]);
  await asRoot(`update public.profiles set role = 'admin' where id = $1`, [ADMIN]);
}, 60_000);

describe('같이 기다려요 알림', () => {
  it('알림 종류·지역·금융기관·은행 목록이 화면(src/lib/push.ts)·금리비교 표와 같다', () => {
    const arr = (name: string) => SQL.match(new RegExp(`${name} <@ array\\[([\\s\\S]*?)\\]`))![1].match(/'([^']+)'/g)!.map((s) => s.slice(1, -1));
    expect(arr('topics')).toEqual(PUSH_TOPICS.map((t) => t.v));
    expect(arr('regions')).toEqual(PUSH_REGIONS.map((r) => r.v));
    const inst = SQL.match(/institution in \(([^)]*)\)/)![1].match(/'([^']+)'/g)!.map((s) => s.slice(1, -1));
    expect(inst).toEqual(PUSH_INSTITUTIONS);
    const banks = new Set(bankRates.products.flatMap((p) => p.banks.map((b) => b.name)));
    for (const b of banks) expect(SQL).toContain(`'${b}'`);
  });
  it('로그인 없이 신청하고, 같은 브라우저가 다시 저장하면 고쳐진다', async () => {
    await save(1, ['base', 'apply'], ['incheon']);
    await save(1, ['base', 'cofix', 'redev'], ['seoul', 'incheon']);
    const s = await get(1);
    expect(s?.topics).toEqual(['base', 'cofix', 'redev']);
    expect(s?.regions).toEqual(['seoul', 'incheon']);
    expect((await asRoot('select count(*)::int as n from public.rate_push_subs')).rows[0].n).toBe(1);
  });
  it('표는 직접 읽거나 쓸 수 없다', async () => {
    await expect(as(null, 'select * from public.rate_push_subs')).rejects.toThrow();
    await expect(as(USER, 'select * from public.rate_push_subs')).rejects.toThrow();
    await expect(as(null, `insert into public.rate_push_subs (endpoint, p256dh, auth, topics) values ('https://x', $1, $2, '{base}')`, [KEY, AUTH])).rejects.toThrow();
    await expect(as(null, 'select * from public.rate_push_state')).rejects.toThrow();
    await expect(as(null, 'select * from public.rate_push_outbox')).rejects.toThrow();
  });
  it('말이 안 되는 신청은 받지 않는다', async () => {
    await expect(save(2, [])).rejects.toThrow('하나 이상');
    await expect(save(2, ['lotto'])).rejects.toThrow('하나 이상');
    await expect(save(2, ['apply'], ['tokyo'])).rejects.toThrow('하나 이상');
    await expect(as(null, 'select public.rate_push_save($1, $2, $3, $4::text[], $5::text[], $6::jsonb)', ['http://plain', KEY, AUTH, ['base'], [], '[]'])).rejects.toThrow('알림 주소');
    await expect(save(2, ['target'])).rejects.toThrow('하나 이상 정해');
    await expect(save(2, ['target'], [], [{ product: 'mortgage', bank: '없는은행', rate: 4 }])).rejects.toThrow('목표 금리');
    await expect(save(2, ['target'], [], [{ product: 'mortgage', bank: '우리은행', rate: 0.5 }])).rejects.toThrow('목표 금리');
    await expect(save(2, ['target'], [], Array.from({ length: 6 }, () => ({ product: 'mortgage', bank: '우리은행', rate: 4 })))).rejects.toThrow('목표 금리');
  });
  it('목표 금리는 쓸 것만 남기고, 브라우저가 보낸 도달 표시(hit)는 지운다', async () => {
    await save(3, ['target'], [], [{ product: 'mortgage', bank: '우리은행', rate: 4.123, hit: '2026-11', x: 1 }]);
    expect((await get(3))?.targets).toEqual([{ product: 'mortgage', bank: '우리은행', rate: 4.12 }]);
  });
  it('함께 기다리는 수는 5명부터 보인다', async () => {
    expect((await counts()).base).toBe(0);
    for (const i of [10, 11, 12, 13]) await save(i, ['base']);
    expect((await counts()).base).toBe(5);
    expect((await counts()).cofix).toBe(0);
  });
  it('알림을 끄면 바로 지워진다', async () => {
    await as(null, 'select public.rate_push_delete($1)', [EP(13)]);
    expect(await get(13)).toBeNull();
    expect((await counts()).base).toBe(0);
  });
  it('운영자만 알림을 넣고 취소할 수 있다', async () => {
    const enqueue = (uid: string | null, args: unknown[]) => as(uid, 'select public.admin_push_enqueue($1, $2, $3, $4, $5, $6, $7::date) as id', args);
    const reg = ['realreg', '인천 연수구 조정대상지역 해제', '국토교통부 발표', '/guide/x/', null, null, null];
    await expect(enqueue(null, reg)).rejects.toThrow();
    await expect(enqueue(USER, reg)).rejects.toThrow('운영진');
    const id = (await enqueue(ADMIN, reg)).rows[0].id as string;
    expect((await as(ADMIN, 'select status from public.rate_push_outbox where id = $1', [id])).rows[0].status).toBe('pending');
    expect((await as(USER, 'select * from public.rate_push_outbox')).rows).toEqual([]);
    await as(ADMIN, 'select public.admin_push_cancel($1)', [id]);
    await expect(as(ADMIN, 'select public.admin_push_cancel($1)', [id])).rejects.toThrow('이미');
    // 특판은 금융기관과 안내장 파일이 있어야 한다
    await expect(enqueue(ADMIN, ['special', '정기예금 특판', '', null, null, null, null])).rejects.toThrow('특판은');
    await expect(enqueue(ADMIN, ['special', '정기예금 특판', '', null, '아무은행', 'a.jpg', null])).rejects.toThrow('특판은');
  });
  it('특판 안내장은 보낸 뒤, 기한 안에만 주소로 볼 수 있다', async () => {
    const id = (await as(ADMIN, `select public.admin_push_enqueue('special', '12개월 정기예금 특판', '', null, 'MG새마을금고', '2026/abc.jpg', null) as id`)).rows[0].id as string;
    const view = async () => (await as(null, 'select public.rate_push_special($1::uuid) as s', [id])).rows[0].s as Record<string, unknown> | null;
    expect(await view()).toBeNull(); // 아직 안 보냄
    await asRoot(`update public.rate_push_outbox set status = 'sent', sent_at = now() where id = $1`, [id]);
    expect((await view())?.institution).toBe('MG새마을금고');
    await asRoot(`update public.rate_push_outbox set expires_on = current_date - 1 where id = $1`, [id]);
    expect(await view()).toBeNull();
  });
  it('공개 소식 목록은 누구나 읽지만 쓸 수는 없다', async () => {
    await asRoot(`insert into public.rate_push_log (topic, title) values ('base', '기준금리 인하')`);
    expect((await as(null, 'select title from public.rate_push_log')).rows).toEqual([{ title: '기준금리 인하' }]);
    await expect(as(null, `insert into public.rate_push_log (topic, title) values ('base', 'x')`)).rejects.toThrow();
  });
  it('운영자는 종류·지역별 신청 수만 본다', async () => {
    await expect(as(USER, 'select * from public.admin_push_stats()')).rejects.toThrow('운영진');
    const r = (await as(ADMIN, 'select what, key, n from public.admin_push_stats()')).rows;
    expect(r.find((x) => x.what === 'all')?.n).toBeGreaterThan(0);
    expect(r.find((x) => x.what === 'region' && x.key === 'incheon')?.n).toBe(1);
  });
});
