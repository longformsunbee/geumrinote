# 인천 정비사업 구역을 인천광역시 정비사업 정보시스템(renewal.incheon.go.kr)에서 매일 새로 읽어
# src/data/redevelopment.json 의 인천 부분을 갈아 끼운다.
# - 목록(정비사업 검색, 10곳씩 페이지): 자치구·사업유형·사업진행단계·구역명·대표지번·구역 id(BARA_…)
# - 구역 상세(사업개요 팝업): 추진과정 단계별 일자(조합설립인가·사업시행인가·관리처분·착공·준공)
# - 넣는 구역: 조합설립인가~착공 단계(금융이 필요한 단계). 준공·후보지·추진위 단계는 뺀다.
#   예전에 정비사업 추적표에서 옮긴 구역 중 목록에서 찾지 못한 곳은 그대로 둔다(시공사·금융기관 값도 유지).
# 서울·경기 구역은 건드리지 않는다. 실행: python scripts/update-redev-incheon.py
import datetime, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'redevelopment.json')
LIST = 'https://renewal.incheon.go.kr/ires/program/0000-0011-0025/program/business/search.do'
DETAIL = 'https://renewal.incheon.go.kr/html/pop/pop_overview.do?busi_ara_id='
KEEP = {'조합설립인가', '사업시행인가', '관리처분', '착공'}
# 상세 페이지 추진과정 이름 → 저장 칸
DATE_KEYS = {'조합설립인가': 'union', '사업시행인가': 'permit', '관리처분': 'mgmt', '착공': 'construction', '준공': 'completion'}
UA = {'User-Agent': 'Mozilla/5.0 (compatible; geumrinote-data-update)'}


def get(url, data=None):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers=UA)
    return urllib.request.urlopen(req, timeout=60).read().decode('utf-8', 'ignore')


def clean(s):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s)).strip()


rows, seen = [], set()
for page in range(1, 40):
    html = get(LIST, {'page': page, 'searchCondition': 1, 'searchKeyword': ''})
    got = 0
    for tr in re.findall(r'<tr>(.*?)</tr>', html[html.find('<tbody'):], re.S):
        td = [clean(x) for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
        m = re.search(r"openPopup_schMap\('(BARA_\d+)'", tr)
        if len(td) >= 6:
            got += 1
            if m and m.group(1) not in seen:
                seen.add(m.group(1))
                rows.append({'id': m.group(1), 'gu': td[1], 'kind': td[2], 'stage': td[3], 'name': td[4], 'lot': td[5]})
    if not got:
        break
    time.sleep(0.3)
if len(rows) < 80:
    sys.exit(f'인천 정비사업 목록이 비정상적으로 짧습니다({len(rows)}곳). 반영하지 않습니다.')

data = json.load(open(OUT, encoding='utf-8'))
bara = lambda p: (re.search(r'BARA_\d+', p.get('sourceUrl') or '') or [None])[0]
old = {bara(p): p for p in data['projects'] if p['sido'] == '인천' and bara(p)}
listed = {r['id'] for r in rows}
today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
EMPTY = {k: None for k in ('union', 'permit', 'builderPick', 'mgmt', 'lenderPick', 'relocation', 'construction', 'completion')}

incheon, changed, added, n = [], [], 0, 0
for r in rows:
    o = old.get(r['id'])
    if r['stage'] not in KEEP:
        if o:
            changed.append(f"{r['name']}: {o.get('stage')} → {r['stage']} (목록에서 뺌)")
        continue
    dates = dict((o or {}).get('dates') or EMPTY)
    try:
        text = clean(re.sub(r'<script.*?</script>', '', get(DETAIL + r['id']), flags=re.S))
        for step, d in re.findall(r'(조합설립인가|사업시행인가|관리처분|착공|준공) \[(\d{4}-\d{2}-\d{2})\]', text):
            if not d.startswith('0000'):
                dates[DATE_KEYS[step]] = d
    except Exception as e:  # 상세가 안 열리면 예전 일자를 그대로 둔다
        print('  상세 실패:', r['name'], e)
    time.sleep(0.2)
    if o and o.get('stage') != r['stage']:
        changed.append(f"{r['name']}: {o.get('stage')} → {r['stage']}")
    if not o:
        added += 1
    n += 1
    incheon.append({
        'id': (o or {}).get('id') or f"인천-b{int(r['id'][5:])}", 'sido': '인천', 'gu': r['gu'] or None, 'kind': r['kind'] or None,
        'name': r['name'], 'lot': r['lot'] or None, 'stage': r['stage'], 'dates': dates,
        'builder': (o or {}).get('builder'), 'lender': (o or {}).get('lender'), 'nextNeed': (o or {}).get('nextNeed') if o and o.get('stage') == r['stage'] else None,
        'sourceUrl': DETAIL + r['id'], 'checkedAt': today,
    })
# 목록에서 찾지 못한 추적표 구역은 그대로 둔다
kept = [p for p in data['projects'] if p['sido'] == '인천' and bara(p) not in listed]

others = [p for p in data['projects'] if p['sido'] != '인천']
data['projects'] = others + incheon + kept
data['checkedAt'] = today
json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'인천 목록 {len(rows)}곳 → 진행 중 {len(incheon)}곳 (새로 {added}곳, 단계 바뀜 {len(changed)}곳) + 목록에 없어 그대로 둔 곳 {len(kept)}곳')
for c in changed[:30]:
    print('  단계 변경:', c)
