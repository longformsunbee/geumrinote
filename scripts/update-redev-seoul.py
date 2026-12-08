# 서울 정비사업 구역을 서울시 정비사업 정보몽땅 목록에서 매일 새로 읽어 src/data/redevelopment.json 의 서울 부분을 갈아 끼운다.
# - 목록(사업장 1천여 곳, 한 페이지): 자치구·사업구분·사업장명·대표지번·진행단계·사업장 주소(cafeUrl)
# - 단계 일자·시공사·금융기관은 목록에 없으므로, 앞서 정비사업 추적표에서 옮겨 둔 값을 cafeUrl로 짝지어 그대로 둔다.
# - 사업이 끝난 구역(이전고시·조합해산·청산)과 지역주택조합은 뺀다.
# 경기·인천 구역은 건드리지 않는다. 실행: python scripts/update-redev-seoul.py
import datetime, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'redevelopment.json')
LIST = 'https://cleanup.seoul.go.kr/cleanup/bsnssttus/lscrMainIndx.do?pageSize=2000&pageIndex=1'
CAFE = 'https://cleanup.seoul.go.kr/cafe/mainIndx.do?cafeUrl='
DONE = re.compile(r'이전고시|해산|청산')
SKIP_KIND = {'지역주택'}

html = urllib.request.urlopen(urllib.request.Request(LIST, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120).read().decode('utf-8', 'ignore')
body = html[html.find('<tbody'):]
rows = []
for tr in re.findall(r'<tr>(.*?)</tr>', body, re.S):
    td = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', x)).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
    m = re.search(r"cafeOpenPopup\('([^']+)'\)", tr)
    if len(td) >= 6 and m:
        rows.append({'gu': td[1], 'kind': td[2], 'name': td[3], 'lot': td[4], 'stage': td[5], 'cafe': m.group(1)})
if len(rows) < 800:
    sys.exit(f'정보몽땅 목록이 비정상적으로 짧습니다({len(rows)}곳). 반영하지 않습니다.')

data = json.load(open(OUT, encoding='utf-8'))
slug = lambda p: (re.search(r'cafeUrl=([^&]+)', p.get('sourceUrl') or '') or [None, None])[1]
old = {slug(p): p for p in data['projects'] if p['sido'] == '서울' and slug(p)}
others = [p for p in data['projects'] if p['sido'] != '서울']
today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
EMPTY = {k: None for k in ('union', 'permit', 'builderPick', 'mgmt', 'lenderPick', 'relocation', 'construction', 'completion')}

seoul, seen, changed, added = [], set(), [], 0
for r in rows:
    if not r['stage'] or DONE.search(r['stage']) or r['kind'] in SKIP_KIND or r['cafe'] in seen:
        continue
    seen.add(r['cafe'])
    o = old.get(r['cafe'])
    if o and o.get('stage') != r['stage']:
        changed.append(f"{r['name']}: {o.get('stage')} → {r['stage']}")
    if not o:
        added += 1
    seoul.append({
        'id': f"서울-{r['cafe']}", 'sido': '서울', 'gu': r['gu'] or None, 'kind': r['kind'] or None, 'name': r['name'],
        'lot': r['lot'] or None, 'stage': r['stage'],
        'dates': (o or {}).get('dates') or dict(EMPTY),
        'builder': (o or {}).get('builder'), 'lender': (o or {}).get('lender'), 'nextNeed': (o or {}).get('nextNeed'),
        'sourceUrl': CAFE + r['cafe'], 'checkedAt': today,
    })

data['projects'] = seoul + others
data['checkedAt'] = today
data['source'] = '서울시 정비사업 정보몽땅(매일)·경기도 온누리·인천 정비사업 공개 자료 (뱅크아파트 정비사업 추적표)'
json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'정보몽땅 {len(rows)}곳 → 서울 진행 중 {len(seoul)}곳 (새로 {added}곳, 단계 바뀜 {len(changed)}곳)')
for c in changed[:30]:
    print('  단계 변경:', c)
