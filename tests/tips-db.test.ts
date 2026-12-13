// 금리 꿀팁 DB(supabase/rate_tips.sql)를 컴퓨터 안의 테스트용 Postgres(PGlite)에 실제로 올려
// 권한(RLS)·자동 검사·운영진 함수가 막아야 할 것을 막는지 확인한다.
// 아파트공감 schema 는 tests/fixtures/aptgonggam-schema.sql (2026-12-13 사본)을 쓴다. 아파트공감 schema 가 바뀌면 사본도 바꾼다.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';

const raw = import.meta.glob<string>(['/supabase/rate_tips.sql', '/tests/fixtures/*.sql'], { query: '?raw', import: 'default', eager: true });
const STUB = raw['/tests/fixtures/supabase-stub.sql'];
const APT = raw['/tests/fixtures/aptgonggam-schema.sql'];
const TIPS = raw['/supabase/rate_tips.sql'];

const ADMIN = '00000000-0000-4000-8000-000000000001';
const ALICE = '00000000-0000-4000-8000-00000000000a';
const BOB = '00000000-0000-4000-8000-00000000000b';
const CAROL = '00000000-0000-4000-8000-00000000000c';
const DAVE = '00000000-0000-4000-8000-00000000000d';

let db: PGlite;

/** 운영 DB 관리자 권한으로 실행(테스트 준비용) */
const asRoot = async (sql: string, params: unknown[] = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  return db.query(sql, params);
};
/** 로그인한 사람(authenticated) 또는 손님(anon) 권한으로 실행 */
const as = async (uid: string | null, sql: string, params: unknown[] = []) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await db.query<Record<string, unknown>>(sql, params);
  } finally {
    await db.exec('reset role;');
  }
};

const BODY = '기존 대출이 3년 지나 중도상환수수료가 없어진 뒤에 갈아탔어요. 은행 세 곳 금리를 비교했고 우대 조건을 맞추니 0.4%p 낮아졌어요.';
let seq = 0;
/** 겹치지 않는 정상 글 한 개를 uid 이름으로 올리고 id 를 돌려준다 */
const insertTip = async (uid: string, over: Record<string, unknown> = {}) => {
  seq += 1;
  const v = { title: `대환 후기 ${seq}번째 이야기`, one_liner: '중도상환수수료 면제 시점을 먼저 봤어요', body: `${BODY} (${seq})`, ...over };
  const r = await as(uid,
    `insert into public.rate_tips (kind, product, base_month, tags, title, one_liner, body, institution, rate_got, rate_before, confirmed)
     values ('refi', 'mortgage', $1::date, $2::text[], $3, $4, $5, '국민은행', 3.85, 4.25, true) returning id`,
    [over.base_month ?? '2026-11-01', over.tags ?? ['refi'], v.title, v.one_liner, v.body]);
  return Number(r.rows[0].id);
};
/** 도배 기준에 걸리지 않게 그 사람의 글 작성 시각을 하루 전으로 미룬다(테스트 준비용) */
const age = (uid: string) => asRoot(`update public.rate_tips set created_at = now() - interval '2 days' where author_id = $1`, [uid]);
const publish = (id: number) => as(ADMIN, 'select public.admin_review_tip($1, $2)', [id, 'publish']);
const statusOf = async (id: number) => (await asRoot('select status from public.rate_tips where id = $1', [id])).rows[0] as { status: string } | undefined;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  await db.exec(APT);
  await db.exec(TIPS);
  await db.exec(TIPS); // 두 번 실행해도 오류가 나지 않아야 한다
  for (const id of [ADMIN, ALICE, BOB, CAROL, DAVE]) await asRoot('insert into auth.users (id) values ($1)', [id]);
  await asRoot(`update public.profiles set role = 'admin' where id = $1`, [ADMIN]);
}, 60_000);

describe('글쓰기와 검수 흐름', () => {
  it('로그인한 사람이 쓰면 검수 대기로 들어가고, 운영자 표시는 붙지 않는다', async () => {
    const id = await insertTip(ALICE);
    const r = (await asRoot('select status, is_operator, author_id from public.rate_tips where id = $1', [id])).rows[0] as Record<string, unknown>;
    expect(r).toEqual({ status: 'pending', is_operator: false, author_id: ALICE });
  });
  it('운영진이 쓴 글에는 운영자 표시가 붙는다', async () => {
    const id = await insertTip(ADMIN);
    expect((await asRoot('select is_operator from public.rate_tips where id = $1', [id])).rows[0]).toEqual({ is_operator: true });
  });
  it('손님(로그인 안 함)은 글을 쓸 수 없다', async () => {
    await expect(insertTip(null as unknown as string)).rejects.toThrow();
  });
  it('검수 대기 글은 손님·다른 사람에게 안 보이고, 승인하면 보인다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    expect((await as(null, 'select id from public.rate_tips where id = $1', [id])).rows).toEqual([]);
    expect((await as(BOB, 'select id from public.rate_tips where id = $1', [id])).rows).toEqual([]);
    expect((await as(ALICE, 'select id from public.rate_tips where id = $1', [id])).rows).toHaveLength(1);
    await publish(id);
    expect((await as(null, 'select id from public.rate_tips where id = $1', [id])).rows).toHaveLength(1);
  });
  it('상태·운영자 표시·공감 수는 본인이 바꿀 수 없다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await expect(as(ALICE, `update public.rate_tips set status = 'published' where id = $1`, [id])).rejects.toThrow(/permission/);
    await expect(as(ALICE, `update public.rate_tips set is_operator = true where id = $1`, [id])).rejects.toThrow(/permission/);
    await expect(as(ALICE, `update public.rate_tips set empathy_count = 999 where id = $1`, [id])).rejects.toThrow(/permission/);
    await expect(as(ALICE, `insert into public.rate_tips (kind, product, base_month, tags, title, one_liner, body, confirmed, status)
      values ('refi','mortgage','2026-11-01','{refi}','상태 바꾸기 시도 글','상태를 직접 공개로 넣어 봅니다', $1, true, 'published')`, [BODY + ' x'])).rejects.toThrow(/permission/);
    expect(await statusOf(id)).toEqual({ status: 'pending' });
  });
  it('승인·반려는 운영진만 할 수 있다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await expect(as(ALICE, 'select public.admin_review_tip($1, $2)', [id, 'publish'])).rejects.toThrow(/운영진만/);
    await expect(as(null, 'select public.admin_review_tip($1, $2)', [id, 'publish'])).rejects.toThrow();
    await expect(as(ADMIN, 'select public.admin_review_tip($1, $2)', [id, 'reject'])).rejects.toThrow(/사유/);
    await as(ADMIN, 'select public.admin_review_tip($1, $2, $3)', [id, 'reject', '홍보·영업 글로 보여요']);
    expect(await statusOf(id)).toEqual({ status: 'rejected' });
  });
  it('승인할 때 운영자가 3줄 요약을 붙일 수 있다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await as(ADMIN, 'select public.admin_review_tip($1, $2, null, $3)', [id, 'publish', '1. 수수료 면제 뒤 갈아탐\n2. 세 곳 비교\n3. 우대 조건 맞춤']);
    const r = (await as(null, 'select status, summary, published_at is not null as pub from public.rate_tips where id = $1', [id])).rows[0];
    expect(r).toEqual({ status: 'published', summary: '1. 수수료 면제 뒤 갈아탐\n2. 세 곳 비교\n3. 우대 조건 맞춤', pub: true });
  });
});

describe('남의 글·공개된 글은 못 고친다', () => {
  it('남의 글은 고치거나 지울 수 없다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    const u = await as(BOB, `update public.rate_tips set title = '남의 글 바꾸기 시도' where id = $1 returning id`, [id]);
    expect(u.rows).toEqual([]);
    const d = await as(BOB, 'delete from public.rate_tips where id = $1 returning id', [id]);
    expect(d.rows).toEqual([]);
    expect((await asRoot('select title from public.rate_tips where id = $1', [id])).rows[0]).not.toEqual({ title: '남의 글 바꾸기 시도' });
  });
  it('남의 이름으로 글을 쓸 수 없다', async () => {
    await expect(as(BOB, `insert into public.rate_tips (author_id, kind, product, base_month, tags, title, one_liner, body, confirmed)
      values ($1,'refi','mortgage','2026-11-01','{refi}','남의 이름으로 쓰기','남의 이름으로 써 봅니다 테스트', $2, true)`, [ALICE, BODY + ' y'])).rejects.toThrow();
  });
  it('본인도 공개된 글은 고칠 수 없지만 지울 수는 있다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await publish(id);
    expect((await as(ALICE, `update public.rate_tips set title = '공개 뒤에 바꾸기 시도' where id = $1 returning id`, [id])).rows).toEqual([]);
    expect((await as(BOB, 'delete from public.rate_tips where id = $1 returning id', [id])).rows).toEqual([]);
    expect((await as(ALICE, 'delete from public.rate_tips where id = $1 returning id', [id])).rows).toEqual([{ id }]);
  });
  it('숨겨진 글은 본인도 지울 수 없다(신고된 글의 흔적을 남김)', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await publish(id);
    await as(ADMIN, 'select public.admin_review_tip($1, $2, $3, null)', [id, 'hide', '확인 중']);
    expect((await as(ALICE, 'delete from public.rate_tips where id = $1 returning id', [id])).rows).toEqual([]);
  });
  it('수정 요청 받은 글을 고치면 다시 검수 대기로 간다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await as(ADMIN, 'select public.admin_review_tip($1, $2, $3)', [id, 'revise', '직접 겪은 일인지 알기 어려워요']);
    expect(await statusOf(id)).toEqual({ status: 'revise' });
    await as(ALICE, `update public.rate_tips set body = $2 where id = $1`, [id, BODY + ' 실행일과 금리를 더 적었어요.']);
    expect(await statusOf(id)).toEqual({ status: 'pending' });
  });
});

describe('자동 검사 (DB 가 막는다)', () => {
  it('전화번호가 있으면 올라가지 않는다', async () => {
    await age(BOB);
    await expect(insertTip(BOB, { body: `${BODY} 궁금하면 010-1234-5678` })).rejects.toThrow(/전화번호/);
    await expect(insertTip(BOB, { body: `${BODY} 0 1 0 1 2 3 4 5 6 7 8` })).rejects.toThrow(/전화번호/);
  });
  it('링크·오픈채팅·홍보 표현·금지어도 막는다', async () => {
    await expect(insertTip(BOB, { body: `${BODY} 오픈채팅방으로 오세요` })).rejects.toThrow(/오픈채팅/);
    await expect(insertTip(BOB, { body: `${BODY} https://loan.example.kr` })).rejects.toThrow(/링크/);
    await expect(insertTip(BOB, { body: `${BODY} 궁금하면 연락 주세요` })).rejects.toThrow(/홍보/);
    await expect(insertTip(BOB, { title: '업계 최저 금리 받은 후기' })).rejects.toThrow(/금지어/);
  });
  it('채권최고액·금리 숫자는 막지 않는다', async () => {
    const id = await insertTip(BOB, { body: `${BODY} 채권최고액은 120%, 금리 3.85%, 2026.11.30 실행.` });
    expect(id).toBeGreaterThan(0);
  });
  it('욕설은 아파트공감과 같은 목록으로 막는다', async () => {
    await expect(insertTip(BOB, { body: `${BODY} 은행 진짜 시1발` })).rejects.toThrow(/욕설/);
  });
  it('미래 기준 월은 막는다', async () => {
    await expect(insertTip(BOB, { base_month: '2099-01-01' })).rejects.toThrow(/이번 달까지/);
  });
  it('고칠 때도 똑같이 검사한다', async () => {
    await age(CAROL);
    const id = await insertTip(CAROL);
    await expect(as(CAROL, `update public.rate_tips set body = $2 where id = $1`, [id, `${BODY} DM 주세요`])).rejects.toThrow(/홍보/);
  });
  it('도배: 10분에 2개까지, 같은 글 반복 금지', async () => {
    await age(DAVE);
    await insertTip(DAVE);
    await insertTip(DAVE);
    await expect(insertTip(DAVE)).rejects.toThrow(/10분 동안 꿀팁은\(는\) 2개까지/);
    await age(DAVE);
    await insertTip(DAVE, { title: '같은 제목 반복 테스트 글', body: `${BODY} 반복` });
    await expect(insertTip(DAVE, { title: '같은 제목 반복 테스트 글', body: `${BODY} 반복 아님` })).rejects.toThrow(/이미 올렸어요/);
  });
  it('글쓰기 정지 회원은 쓸 수 없다', async () => {
    await asRoot(`update public.profiles set banned_until = now() + interval '7 days' where id = $1`, [CAROL]);
    await age(CAROL);
    await expect(insertTip(CAROL)).rejects.toThrow();
    await asRoot(`update public.profiles set banned_until = null where id = $1`, [CAROL]);
  });
});

describe('공감·신고', () => {
  it('공개 글에만 1인 1회 공감, 공감 수가 맞게 센다', async () => {
    await age(ALICE);
    const pending = await insertTip(ALICE);
    await expect(as(BOB, 'insert into public.rate_tip_empathies (tip_id) values ($1)', [pending])).rejects.toThrow();
    await age(ALICE);
    const id = await insertTip(ALICE);
    await publish(id);
    await as(BOB, 'insert into public.rate_tip_empathies (tip_id) values ($1)', [id]);
    await expect(as(BOB, 'insert into public.rate_tip_empathies (tip_id) values ($1)', [id])).rejects.toThrow();
    await as(CAROL, 'insert into public.rate_tip_empathies (tip_id) values ($1)', [id]);
    expect((await as(null, 'select empathy_count from public.rate_tips where id = $1', [id])).rows[0]).toEqual({ empathy_count: 2 });
    await as(BOB, 'delete from public.rate_tip_empathies where tip_id = $1', [id]);
    expect((await as(null, 'select empathy_count from public.rate_tips where id = $1', [id])).rows[0]).toEqual({ empathy_count: 1 });
    await expect(as(null, 'insert into public.rate_tip_empathies (tip_id) values ($1)', [id])).rejects.toThrow();
  });
  it('신고 3건이 쌓이면 자동으로 숨기고, 신고 내용은 운영진만 본다', async () => {
    await age(ALICE);
    const id = await insertTip(ALICE);
    await publish(id);
    for (const u of [BOB, CAROL, DAVE]) await as(u, 'insert into public.rate_tip_reports (tip_id, reason) values ($1, $2)', [id, '홍보 글 같아요']);
    expect(await statusOf(id)).toEqual({ status: 'hidden' });
    expect((await as(null, 'select id from public.rate_tips where id = $1', [id])).rows).toEqual([]);
    expect((await as(BOB, 'select id from public.rate_tip_reports where tip_id = $1', [id])).rows).toEqual([]);
    expect((await as(ADMIN, 'select id from public.rate_tip_reports where tip_id = $1', [id])).rows).toHaveLength(3);
    await as(ADMIN, 'select public.admin_review_tip($1, $2)', [id, 'unhide']);
    expect(await statusOf(id)).toEqual({ status: 'published' });
  });
});
