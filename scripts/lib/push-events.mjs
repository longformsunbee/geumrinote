// '같이 기다려요' 알림: 지난번 본 값(state)과 지금 자료를 비교해 보낼 소식을 만들고, 사람마다 한 통으로 묶는다.
// 네트워크를 쓰지 않는 순수 함수만 둔다(tests/push-events.test.ts). 발송은 scripts/push-send.mjs

export const REGION_CODE = {
  서울: 'seoul', 경기: 'gyeonggi', 인천: 'incheon', 부산: 'busan', 대구: 'daegu', 광주: 'gwangju', 대전: 'daejeon',
  울산: 'ulsan', 세종: 'sejong', 강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 전남: 'jeonnam',
  경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju',
};
export const REGION_NAME = Object.fromEntries(Object.entries(REGION_CODE).map(([k, v]) => [v, k]));
const COFIX = [['cofix_new', '신규취급액 기준'], ['cofix_balance', '잔액 기준'], ['cofix_new_balance', '신잔액 기준']];
const PRODUCT_NAME = { mortgage: '주담대', jeonse: '전세대출', credit: '신용대출' };
const f2 = (n) => Number(n).toFixed(2);
const short = (names, max = 2) => names.length <= max ? names.join(', ') : `${names.slice(0, max).join(', ')} 외 ${names.length - max}곳`;

/**
 * 지난번 본 값과 비교해 공개 소식(events)과 다음 state 를 만든다. 처음 보는 항목은 소식 없이 기록만 한다.
 * @param {{ base?: number, cofix?: Record<string, number>, bankDisclosed?: string, applySeen?: string[], redevStage?: Record<string, string> }} state
 * @param {{ indicators: any, bankRates: any, applyComplexes: any[], redevProjects: any[] }} data
 */
export function computeEvents(state, data) {
  const events = [];
  const next = { ...state };
  const ind = Object.fromEntries((data.indicators?.items ?? []).map((i) => [i.id, i]));

  // 기준금리: 내려갔을 때만
  const base = ind.base?.value;
  if (typeof base === 'number') {
    if (typeof state.base === 'number' && base < state.base) {
      events.push({ topic: 'base', title: `한국은행 기준금리 인하: ${f2(state.base)}% → ${f2(base)}%`, body: `${ind.base.label ?? ''} 발표. 변동금리·신규 대출 금리에 차례로 반영돼요.`.trim(), url: '/rates/indicators/' });
    }
    next.base = base;
  }

  // 코픽스: 셋 중 하나라도 내려가면 한 통
  const cofixNow = Object.fromEntries(COFIX.filter(([id]) => typeof ind[id]?.value === 'number').map(([id]) => [id, ind[id].value]));
  if (state.cofix) {
    const down = COFIX.filter(([id]) => typeof state.cofix[id] === 'number' && typeof cofixNow[id] === 'number' && cofixNow[id] < state.cofix[id]);
    if (down.length) {
      events.push({ topic: 'cofix', title: `코픽스 하락: ${down.map(([id, n]) => `${n} ${f2(cofixNow[id])}%`).join(', ')}`, body: down.map(([id, n]) => `${n} ${f2(state.cofix[id])}% → ${f2(cofixNow[id])}%`).join(' · '), url: '/rates/indicators/' });
    }
  }
  if (Object.keys(cofixNow).length) next.cofix = { ...(state.cofix ?? {}), ...cofixNow };

  // 은행 공시가 새 달로 바뀌었는지 (목표 금리 검사는 사람마다 matchTargets 로)
  next.bankDisclosed = data.bankRates?.disclosedAt ?? state.bankDisclosed;
  const bankChanged = Boolean(state.bankDisclosed && data.bankRates?.disclosedAt && data.bankRates.disclosedAt !== state.bankDisclosed);

  // 청약: 처음 보는 단지를 지역별로 한 통
  const seen = new Set(state.applySeen ?? []);
  if (state.applySeen) {
    const fresh = new Map();
    for (const c of data.applyComplexes ?? []) {
      if (seen.has(c.id) || !REGION_NAME[c.sido]) continue;
      if (!fresh.has(c.sido)) fresh.set(c.sido, []);
      fresh.get(c.sido).push(c.name.replace(/\(.*?\)/g, '').trim());
    }
    for (const [sido, names] of fresh) {
      events.push({ topic: 'apply', region: sido, title: `${REGION_NAME[sido]} 새 청약 ${names.length}곳`, body: short(names), url: '/apply/' });
    }
  }
  // 오래된 것은 잊어도 되지만, 다시 나타나 알림이 가지 않게 최근 2,000개를 기억한다
  next.applySeen = [...new Set([...(data.applyComplexes ?? []).map((c) => c.id), ...(state.applySeen ?? [])])].slice(0, 2000);

  // 재건축·재개발: 단계가 바뀐 곳을 지역별로 한 통
  const stageNow = {};
  for (const p of data.redevProjects ?? []) if (p.id && p.stage) stageNow[p.id] = p.stage;
  if (state.redevStage) {
    const moved = new Map();
    for (const p of data.redevProjects ?? []) {
      const before = state.redevStage[p.id];
      const code = REGION_CODE[p.sido];
      if (!before || before === p.stage || !code) continue;
      if (!moved.has(code)) moved.set(code, []);
      moved.get(code).push(`${(p.name ?? '').replace(/(아파트)?\s*(주택)?(재건축|재개발)?\s*정비사업\s*조합.*$/, '').trim() || p.name}(${p.stage})`);
    }
    for (const [code, items] of moved) {
      events.push({ topic: 'redev', region: code, title: `${REGION_NAME[code]} 재건축·재개발 ${items.length}곳 다음 단계로`, body: short(items), url: '/redev/' });
    }
  }
  next.redevStage = { ...(state.redevStage ?? {}), ...stageNow };

  return { events, next, bankChanged };
}

/** 목표 금리 검사: 새 공시에서 평균 금리가 목표 이하인 것. hit 에 공시월을 적어 같은 목표로 다시 보내지 않는다 */
export function matchTargets(targets, bankRates) {
  const hits = [];
  const month = bankRates?.disclosedAt;
  const updated = (targets ?? []).map((t) => {
    if (t.hit) return t;
    const prod = bankRates?.products?.find((p) => p.key === t.product);
    const avg = prod?.banks?.find((b) => b.name === t.bank)?.rates?.avg;
    if (typeof avg === 'number' && avg <= t.rate) {
      hits.push({ topic: 'target', title: `${t.bank} ${PRODUCT_NAME[t.product] ?? t.product} 평균 ${f2(avg)}%: 목표 ${f2(t.rate)}% 도달`, body: `${month} 공시 기준(은행연합회). 실제 금리는 신용점수·조건에 따라 달라요.`, url: `/rates/?p=${t.product}&bank=${encodeURIComponent(t.bank)}` });
      return { ...t, hit: month };
    }
    return t;
  });
  return { hits, targets: updated };
}

/** 한 사람이 받을 소식 고르기: 고른 종류만, 지역이 있는 소식은 고른 지역만 */
export function pickFor(sub, events) {
  const topics = new Set(sub.topics ?? []);
  const regions = new Set(sub.regions ?? []);
  return events.filter((e) => topics.has(e.topic) && (!e.region || regions.has(e.region)));
}

/** 여러 소식을 알림 한 통으로. 하나면 그대로, 여럿이면 '금리공감 알림 N건' + 최근 소식 화면 */
export function bundle(items) {
  if (items.length === 0) return null;
  if (items.length === 1) return { title: items[0].title, body: items[0].body, url: items[0].url };
  return { title: `금리공감 알림 ${items.length}건`, body: items.slice(0, 3).map((i) => `· ${i.title}`).join('\n') + (items.length > 3 ? `\n외 ${items.length - 3}건` : ''), url: '/alerts/' };
}

/** 운영자가 넣은 알림 → 보낼 내용과 받을 종류 */
export function outboxMessage(o) {
  if (o.kind === 'special') {
    return { topic: 'special', title: '금융기관 특판상품 알림', body: `[${o.institution}] ${o.title}`, url: `/alerts/special/?id=${o.id}` };
  }
  return { topic: o.kind, title: o.title, body: o.body ?? '', url: o.url || '/alerts/' };
}

/** 한국 시간으로 지금 몇 시인지 (밤에는 보내지 않는다) */
export function kstHour(d = new Date()) {
  return (d.getUTCHours() + 9) % 24;
}
