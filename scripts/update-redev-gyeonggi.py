# 경기 정비사업 구역 단계를 경기도 정비사업 온누리(www.gg.go.kr/onnuri) 사업장 검색에서 매일 읽어
# src/data/redevelopment.json 의 경기 부분을 고친다.
# - 온누리 사업장 검색은 사업진행단계별 목록만 준다(단계 코드마다 한 페이지). 온누리에 등록된 구역만 나오며
#   (2026-12-09 기준 59곳), 정비사업 추적표에서 옮긴 경기 140곳 가운데 일부만 겹친다.
# - 이름(공백·'구역' 등 뺀 값)과 시군이 같은 구역은 단계를 온누리 값으로 바꾸고, 사업이 끝난 구역(준공인가 이후)은 뺀다.
# - 추적표에 없던 구역은 조합설립인가~분양 단계일 때만 새로 넣는다.
# - 온누리에 없는 추적표 구역은 그대로 둔다(단계·일자·시공사 유지).
# 서울·인천 구역은 건드리지 않는다. 실행: python scripts/update-redev-gyeonggi.py
import datetime, json, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'redevelopment.json')
LIST = 'https://www.gg.go.kr/onnuri/view.do?no=109&bizaraPrgrsStepCd='
STEPS = {'1110': '정비예정구역지정', '1120': '재건축진단', '1130': '정비구역지정', '1220': '정비구역지정 전', '1210': '정비구역지정 후',
         '1310': '조합설립인가', '1320': '사업시행인가', '1330': '관리처분인가', '1340': '철거', '1350': '착공', '1360': '분양',
         '1370': '준공인가', '1380': '이전고시', '1390': '조합해산', '1410': '조합청산'}
ACTIVE = {'1310', '1320', '1330', '1340', '1350', '1360'}
DONE = {'1370', '1380', '1390', '1410'}
UA = {'User-Agent': 'Mozilla/5.0 (compatible; geumrinote-data-update)'}
norm = lambda s: re.sub(r'[\s()·\-_.,Ⅰ-Ⅹ]|구역|정비사업|조합|주택|재개발|재건축', '', s or '')
city = lambda s: (s or '').split()[0] if s else ''

rows = {}
for code, step in STEPS.items():
    html = urllib.request.urlopen(urllib.request.Request(LIST + code, headers=UA), timeout=60).read().decode('utf-8', 'ignore')
    for li in re.findall(r'<li>\s*<div class="lbox">(.*?)</li>', html, re.S):
        name = re.search(r'<span class="txt">(.*?)</span>', li, re.S)
        sigun = re.search(r'지자체명 : ([^<]+)', li)
        kind = re.search(r'사업구분 : ([^<]+)', li)
        bid = re.search(r"show\('(BARA_\d+)'\)", li)
        if name and bid:
            rows[bid.group(1)] = {'id': bid.group(1), 'name': name.group(1).strip(), 'sigun': (sigun.group(1) if sigun else '').strip(),
                                  'kind': (kind.group(1) if kind else '').strip() or None, 'code': code, 'stage': step}
    time.sleep(0.3)
if len(rows) < 30:
    sys.exit(f'경기 온누리 목록이 비정상적으로 짧습니다({len(rows)}곳). 반영하지 않습니다.')

data = json.load(open(OUT, encoding='utf-8'))
today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
EMPTY = {k: None for k in ('union', 'permit', 'builderPick', 'mgmt', 'lenderPick', 'relocation', 'construction', 'completion')}
by_key = {}
for r in rows.values():
    by_key.setdefault((norm(r['name']), city(r['sigun'])), r)

gg, used, changed, dropped = [], set(), [], []
for p in (p for p in data['projects'] if p['sido'] == '경기'):
    r = by_key.get((norm(p['name']), city(p['gu'])))
    if not r:
        gg.append(p)
        continue
    used.add(r['id'])
    if r['code'] in DONE:
        dropped.append(f"{p['name']}: {p.get('stage')} → {r['stage']} (목록에서 뺌)")
        continue
    if p.get('stage') != r['stage']:
        changed.append(f"{p['name']}: {p.get('stage')} → {r['stage']}")
        p = {**p, 'stage': r['stage'], 'nextNeed': None}
    gg.append({**p, 'sourceUrl': LIST + r['code'], 'checkedAt': today})

added = 0
for r in rows.values():
    if r['id'] in used or r['code'] not in ACTIVE:
        continue
    added += 1
    gg.append({
        'id': f"경기-b{int(r['id'][5:])}", 'sido': '경기', 'gu': r['sigun'] or None, 'kind': r['kind'], 'name': r['name'], 'lot': None,
        'stage': r['stage'], 'dates': dict(EMPTY), 'builder': None, 'lender': None, 'nextNeed': None,
        'sourceUrl': LIST + r['code'], 'checkedAt': today,
    })

data['projects'] = [p for p in data['projects'] if p['sido'] != '경기'] + gg
data['checkedAt'] = today
json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'경기 온누리 {len(rows)}곳 → 경기 {len(gg)}곳 (추적표와 겹침 {len(used)}곳, 새로 {added}곳, 단계 바뀜 {len(changed)}곳, 사업 끝나 뺌 {len(dropped)}곳)')
for c in (changed + dropped)[:30]:
    print('  ', c)
