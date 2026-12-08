# 최근 12개월 청약 단지의 중도금 납부 일정 → src/data/apply-interim.json
# 청약홈 단지 상세 페이지에서 "모집공고문 보기" PDF를 받아 공급금액·납부일정 표의 날짜를 읽는다.
# 실행: python scripts/fetch-interim-schedule.py [개수(기본 40)] [--all] [--redo(정리본을 비우고 다시)]
#   수도권(서울·경기·인천) → 세대수 큰 순으로, 아직 정리하지 않은 단지부터 처리한다.
#   받은 PDF는 %TEMP%/geumrinote-notices 에 저장해 다시 받지 않는다.
# 읽는 방법(추정이 아니라 공고문 날짜 그대로):
#   "중도금" 납부표 머리글 뒤에 나오는 날짜(YYYY.MM.DD)를 순서대로 모으고,
#   "N회(10%)" 머리글 수로 회차를 고르고(2차 계약금 날짜가 섞이면 앞 하나를 뺀다), 머리글을 못 읽으면
#   계약 시작일 뒤 45일이 넘는 첫 날짜부터를 중도금 회차로 본다.
#   회차 수가 "N회(" 머리글 수와 맞지 않거나 날짜를 못 찾으면 비워 두고 사유를 남긴다.
import json, os, re, sys, time, urllib.request, datetime, tempfile
import pypdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARCH = os.path.join(ROOT, 'src', 'data', 'apply-archive.json')
OUT = os.path.join(ROOT, 'src', 'data', 'apply-interim.json')
CACHE = os.path.join(tempfile.gettempdir(), 'geumrinote-notices')
os.makedirs(CACHE, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0'}
CAP = ('서울', '경기', '인천')

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()

def pdf_text(cid, detail_url):
    path = os.path.join(CACHE, cid + '.pdf')
    if not os.path.exists(path):
        html = get(detail_url).decode('utf-8', 'ignore')
        m = re.search(r'href="(https://static\.applyhome\.co\.kr/ai/aia/getAtchmnfl\.do\?[^"]+)"[^>]*>\s*모집공고문 보기', html)
        if not m:
            return None, '공고문 PDF 링크 없음'
        data = get(m.group(1).replace('&amp;', '&'))
        if not data.startswith(b'%PDF'):
            return None, '공고문이 PDF가 아님'
        open(path, 'wb').write(data)
        time.sleep(1)
    try:
        r = pypdf.PdfReader(path)
        return '\n'.join((p.extract_text() or '') for p in r.pages), None
    except Exception as e:
        return None, f'PDF 읽기 실패: {e}'

DATE = re.compile(r'(20\d\d)[.\-/]\s?(\d{1,2})[.\-/]\s?(\d{1,2})')

def parse(text, contract_from):
    # 납부표 머리글: "중도금(60%)" 같은 표기 뒤 1,500자 안
    for m in re.finditer(r'중\s*도\s*금\s*\(\s*(\d{2})\s*%\s*\)', text):
        win = text[m.end(): m.end() + 1500]
        rounds = len(set(re.findall(r'(\d)\s*(?:회|차)\s*\(\s*\d{1,2}\s*%\s*\)', win[:400])))
        dates = []
        for d in DATE.finditer(win[:900]):
            y, mo, da = int(d.group(1)), int(d.group(2)), int(d.group(3))
            try:
                dates.append(datetime.date(y, mo, da))
            except ValueError:
                pass
        if len(dates) < 2:
            continue
        cf = datetime.date.fromisoformat(contract_from) if contract_from else dates[0] - datetime.timedelta(days=120)
        seq = None
        # 회차 머리글 수(N)를 알면 그것으로 고른다: 날짜가 N개면 전부, N+1개면 맨 앞(계약 뒤 45일 안이면 2차 계약금) 또는 맨 뒤(잔금)를 뺀다
        if rounds and len(dates) in (rounds, rounds + 1) and dates == sorted(dates):
            if len(dates) == rounds:
                seq = dates
            elif dates[0] <= cf + datetime.timedelta(days=45):
                seq = dates[1:]
            else:
                seq = dates[:rounds]
        if seq is None:
            # 머리글을 못 읽었으면: 계약 시작일 뒤 45일이 넘는 첫 날짜부터 오름차순인 동안
            inter = [d for d in dates if d > cf + datetime.timedelta(days=45)]
            seq = []
            for d in inter:
                if seq and d <= seq[-1]:
                    break
                seq.append(d)
        if not seq:
            continue
        return {'ratio': int(m.group(1)), 'rounds': rounds or None, 'dates': [d.isoformat() for d in seq]}, None
    return None, '납부표 날짜를 찾지 못함'

def main():
    n = 40
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if args:
        n = int(args[0])
    if '--all' in sys.argv:
        n = 10 ** 6
    arch = json.load(open(ARCH, encoding='utf-8'))
    out = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {'checkedAt': None, 'source': '청약홈 입주자모집공고문(공급금액 및 납부일정 표)', 'items': {}}
    items = out['items']
    if '--redo' in sys.argv:
        items.clear()  # PDF는 캐시에서 다시 읽는다
    # 목록에서 빠진 단지(입주가 지난 단지 등)는 정리본에서도 뺀다
    live = {c['id'] for c in arch['complexes']}
    for k in [k for k in items if k not in live]:
        del items[k]
    todo = [c for c in arch['complexes'] if c['id'] not in items]
    todo.sort(key=lambda c: (0 if c['region'].startswith(CAP) else 1, -(c['households'] or 0)))
    done = ok = 0
    for c in todo[:n]:
        try:
            text, err = pdf_text(c['id'], c['noticeUrl'])
            res, err2 = (parse(text, c.get('contractFrom')) if text else (None, err))
        except Exception as e:
            res, err2 = None, f'받기 실패: {e}'
        if res:
            first = res['dates'][0]
            warn = None
            if res['rounds'] and res['rounds'] != len(res['dates']):
                warn = f"회차 머리글 {res['rounds']}개, 날짜 {len(res['dates'])}개"
            # 회차 수가 안 맞으면(조합원 취소분처럼 남은 회차만 있는 공고 등) 1회차로 쓰지 않는다
            items[c['id']] = ({'name': c['name'], 'first': None, 'dates': [], 'ratio': None, 'check': f'회차 수가 맞지 않아 비움({warn})'} if warn
                              else {'name': c['name'], 'first': first, 'dates': res['dates'], 'ratio': res['ratio'], 'check': None})
            ok += 1
            print(f"OK  {c['id']} {c['name']} 1회차 {first} ({len(res['dates'])}회){' ※' + warn if warn else ''}")
        else:
            items[c['id']] = {'name': c['name'], 'first': None, 'dates': [], 'ratio': None, 'check': err2}
            print(f"--  {c['id']} {c['name']}: {err2}")
        done += 1
    out['checkedAt'] = datetime.date.today().isoformat()
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    left = len(todo) - done
    print(f'이번에 {done}곳 처리, 일정 찾음 {ok}곳, 남은 단지 {left}곳')

if __name__ == '__main__':
    main()
