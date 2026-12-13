// '같이 기다려요' 알림 발송 (GitHub Actions push-send.yml, 한국 시간 08~21시 1시간마다)
// 1) 운영자가 넣은 알림(특판 안내장·규제 소식)을 보낸다
// 2) 사이트 자료(기준금리·코픽스·은행 공시·청약·정비사업)를 지난번 본 값과 비교해 자동 소식을 만들어, 사람마다 한 통으로 묶어 보낸다
// 3) 만료된 알림 주소와 12개월 넘게 다시 저장하지 않은 신청을 지운다
// 필요한 비밀값: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PRIVATE_KEY. 없으면 아무것도 하지 않고 끝낸다.
// --dry: 보내지 않고 무엇을 보낼지만 출력한다(state 도 저장하지 않음)
import { readFileSync } from 'node:fs';
import webpush from 'web-push';
import { computeEvents, matchTargets, pickFor, bundle, outboxMessage, kstHour } from './lib/push-events.mjs';

const DRY = process.argv.includes('--dry');
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_PUBLIC = readFileSync('src/lib/push.ts', 'utf8').match(/VAPID_PUBLIC = '([^']+)'/)[1];
const OPEN = readFileSync('src/lib/push.ts', 'utf8').match(/PUSH_OPEN_DATE: string = '([^']*)'/)[1];

if (!URL_ || !KEY || !VAPID_PRIVATE) {
  console.log('알림 비밀값이 없어 건너뜁니다.');
  process.exit(0);
}
if (!OPEN) {
  console.log('알림을 아직 열지 않았습니다(PUSH_OPEN_DATE 비어 있음).');
  process.exit(0);
}
if (!DRY && (kstHour() < 8 || kstHour() >= 22)) {
  console.log('밤에는 보내지 않습니다.');
  process.exit(0);
}
webpush.setVapidDetails('https://www.geumrigonggam.co.kr/', VAPID_PUBLIC, VAPID_PRIVATE);

// 옛 service_role 키(eyJ…)는 Authorization 에도 넣고, 새 비밀 키(sb_secret_…)는 apikey 만으로 보낸다.
const H = { apikey: KEY, ...(KEY?.startsWith('eyJ') ? { Authorization: `Bearer ${KEY}` } : {}), 'Content-Type': 'application/json' };
async function rest(path, init = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path.split('?')[0]} → ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** 한 사람에게 보내기. 만료된 주소(404·410)는 지운다. 보냈으면 true */
const dead = new Set();
async function send(sub, msg) {
  if (DRY) { console.log(`[보낼 것] #${sub.id} ${msg.title} → ${msg.url}`); return true; }
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ ...msg, tag: msg.tag ?? msg.url }), { TTL: 60 * 60 * 24 });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) dead.add(sub.id);
    else console.warn(`#${sub.id} 보내기 실패: ${e.statusCode ?? ''} ${e.message}`);
    return false;
  }
}

const subs = await rest('rate_push_subs?select=id,endpoint,p256dh,auth,topics,regions,targets,updated_at');
console.log(`신청 ${subs.length}명`);

// 1) 운영자가 넣은 알림
const outbox = await rest('rate_push_outbox?status=eq.pending&order=created_at.asc&select=*');
for (const o of outbox) {
  const msg = outboxMessage(o);
  let n = 0;
  for (const s of subs) if (s.topics.includes(msg.topic) && (await send(s, msg))) n++;
  console.log(`운영자 알림 '${o.title}' → ${n}명`);
  if (DRY) continue;
  await rest(`rate_push_outbox?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'sent', sent_at: new Date().toISOString(), sent_n: n }) });
  if (o.kind !== 'special') await rest('rate_push_log', { method: 'POST', body: JSON.stringify({ topic: o.kind, title: o.title.slice(0, 80), body: (o.body ?? '').slice(0, 400), url: o.url }) });
}

// 2) 자동 소식
const stateRows = await rest('rate_push_state?key=eq.auto&select=value');
const state = stateRows[0]?.value ?? {};
const data = {
  indicators: json('src/data/indicators.json'),
  bankRates: json('src/data/bank-rates.json'),
  applyComplexes: [...(json('src/data/apply-week.json').complexes ?? []), ...(json('src/data/apply-week-next.json').complexes ?? [])],
  redevProjects: [...json('src/data/redevelopment.json').projects, ...json('src/data/redevelopment-national.json').projects],
};
const { events, next, bankChanged } = computeEvents(state, data);
console.log(`자동 소식 ${events.length}건${bankChanged ? ', 은행 공시 새 달' : ''}`);
for (const e of events) console.log(`  · ${e.title}`);

let auto = 0;
for (const s of subs) {
  const items = pickFor(s, events);
  let targets = null;
  if (bankChanged && s.topics.includes('target')) {
    const m = matchTargets(s.targets, data.bankRates);
    items.push(...m.hits);
    if (m.hits.length) targets = m.targets;
  }
  const msg = bundle(items);
  if (msg && (await send(s, msg))) auto++;
  if (targets && !DRY) await rest(`rate_push_subs?id=eq.${s.id}`, { method: 'PATCH', body: JSON.stringify({ targets, last_sent_at: new Date().toISOString() }) });
}
console.log(`자동 알림 ${auto}명`);

if (!DRY) {
  for (const e of events) await rest('rate_push_log', { method: 'POST', body: JSON.stringify({ topic: e.topic, title: e.title.slice(0, 80), body: (e.body ?? '').slice(0, 400), url: e.url, region: e.region ?? null }) });
  await rest('rate_push_state', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ key: 'auto', value: next, updated_at: new Date().toISOString() }) });

  // 3) 정리: 만료 주소, 12개월 넘은 신청, 12개월 넘은 소식·발송 기록
  for (const id of dead) await rest(`rate_push_subs?id=eq.${id}`, { method: 'DELETE' });
  const yearAgo = new Date(Date.now() - 365 * 86400_000).toISOString();
  await rest(`rate_push_subs?updated_at=lt.${yearAgo}`, { method: 'DELETE' });
  await rest(`rate_push_log?created_at=lt.${yearAgo}`, { method: 'DELETE' });
  await rest(`rate_push_outbox?status=neq.pending&created_at=lt.${yearAgo}`, { method: 'DELETE' });
  console.log(`만료 주소 ${dead.size}개 정리`);
}
