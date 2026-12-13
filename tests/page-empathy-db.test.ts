// '나도 같은 고민이에요' 버튼 DB(supabase/rate_page_empathy.sql)를 테스트용 Postgres(PGlite)에 올려
// 한 브라우저 한 번, 취소, 도배 방지, 직접 쓰기·읽기 금지를 확인한다.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const raw = import.meta.glob<string>(['/supabase/rate_page_empathy.sql', '/tests/fixtures/supabase-stub.sql'], { query: '?raw', import: 'default', eager: true });
const STUB = raw['/tests/fixtures/supabase-stub.sql'];
const SQL = raw['/supabase/rate_page_empathy.sql'];

let db: PGlite;
const asRoot = async (sql: string, params: unknown[] = []) => {
  await db.exec('reset role;');
  return db.query<Record<string, unknown>>(sql, params);
};
/** 손님(anon) 권한으로 실행 */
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
const press = async (key: string, c: string, on = true) =>
  Number((await asAnon('select public.rate_page_empathize($1, $2::uuid, $3) as n', [key, c, on])).rows[0].n);
const count = async (key: string) =>
  Number((await asAnon('select n from public.rate_page_empathy_counts where page_key = $1', [key])).rows[0]?.n ?? 0);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(SQL);
  await db.exec(SQL); // 두 번 실행해도 오류가 나지 않아야 한다
}, 60_000);

describe('나도 같은 고민이에요', () => {
  it('누르면 숫자가 오르고, 같은 브라우저가 다시 눌러도 한 번만 센다', async () => {
    const a = client();
    expect(await press('qna/sample-one', a)).toBe(1);
    expect(await press('qna/sample-one', a)).toBe(1);
    expect(await press('qna/sample-one', client())).toBe(2);
    expect(await count('qna/sample-one')).toBe(2);
  });
  it('취소하면 숫자가 내려가고, 누르지 않은 브라우저의 취소는 숫자를 바꾸지 않는다', async () => {
    const a = client();
    await press('guide/sample-two', a);
    await press('guide/sample-two', client());
    expect(await press('guide/sample-two', client(), false)).toBe(2);
    expect(await press('guide/sample-two', a, false)).toBe(1);
    expect(await press('guide/sample-two', a, false)).toBe(1);
  });
  it('Q&A·가이드 주소 형식이 아니면 받지 않는다', async () => {
    for (const bad of ['tips/1', 'qna/', 'qna/Upper', "qna/x'; drop table x", 'guide/' + 'a'.repeat(101)]) {
      await expect(press(bad, client())).rejects.toThrow('글 주소가 올바르지 않아요');
    }
  });
  it('한 글에 10분 동안 새 공감은 30개까지만', async () => {
    for (let i = 0; i < 30; i += 1) await press('qna/flood', client());
    await expect(press('qna/flood', client())).rejects.toThrow('잠시 후 다시');
    expect(await count('qna/flood')).toBe(30);
    await asRoot(`update public.rate_page_empathies set created_at = now() - interval '11 minutes' where page_key = 'qna/flood'`);
    expect(await press('qna/flood', client())).toBe(31);
  });
  it('한 브라우저는 하루 50개 글까지만', async () => {
    const a = client();
    for (let i = 0; i < 50; i += 1) await press(`guide/many-${i}`, a);
    await expect(press('guide/many-50', a)).rejects.toThrow('잠시 후 다시');
  });
  it('손님은 표에 직접 쓰거나 누가 눌렀는지 읽을 수 없고, 숫자 표는 고칠 수 없다', async () => {
    await expect(asAnon(`insert into public.rate_page_empathies (page_key, client_id) values ('qna/direct', $1::uuid)`, [client()])).rejects.toThrow();
    await expect(asAnon('select * from public.rate_page_empathies')).rejects.toThrow();
    await expect(asAnon(`update public.rate_page_empathy_counts set n = 9999 where page_key = 'qna/sample-one'`)).rejects.toThrow();
    await expect(asAnon(`insert into public.rate_page_empathy_counts (page_key, n) values ('qna/fake', 500)`)).rejects.toThrow();
    expect(await count('qna/sample-one')).toBe(2);
  });
});
