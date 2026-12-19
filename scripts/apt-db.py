"""아파트 단지·타입 엑셀(대표님 구글드라이브 '전국아파트단지정보_KB부동산' 폴더) → 사이트용 파일 2가지.

1) public/apt/<시도>.json  : 단지 이름·주소·면적 목록 (가격 없음, 공개)
   public/apt/index.json   : 준비된 시도 목록
2) .apt-prices/<파일이름>.json : 단지·타입별 가격 (git 제외). scripts/apt-db-upload.mjs 가 Supabase 로 보낸다.

같은 시도 파일이 이미 있으면 단지 id 기준으로 합친다(새 파일 값이 우선). 지역 파일이 올 때마다 그대로 돌리면 된다.
가격 기준: 매매 일반가. 정식 시세가 없으면 추정 시세(src=ai, 화면에 '참고용 추정' 표시), 둘 다 없으면 '계산 자료 없음'.

사용: python scripts/apt-db.py <엑셀 경로>
"""
import collections
import hashlib
import json
import pathlib
import sys

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT / 'public' / 'apt'
PRI = ROOT / '.apt-prices'

SIDO = {
    '서울특별시': 'seoul', '경기도': 'gyeonggi', '인천광역시': 'incheon', '부산광역시': 'busan', '대구광역시': 'daegu',
    '광주광역시': 'gwangju', '대전광역시': 'daejeon', '울산광역시': 'ulsan', '세종특별자치시': 'sejong',
    '강원특별자치도': 'gangwon', '강원도': 'gangwon', '충청북도': 'chungbuk', '충청남도': 'chungnam',
    '전북특별자치도': 'jeonbuk', '전라북도': 'jeonbuk', '전라남도': 'jeonnam', '경상북도': 'gyeongbuk',
    '경상남도': 'gyeongnam', '제주특별자치도': 'jeju',
}
GWANGJU_GU = {'동구', '서구', '남구', '북구', '광산구'}
OFFICIAL = ('KB시세', 'KB시세(일반가만,상·하위 미수집)')
COLS = ['시도', '시군구', '지번주소', '단지명', '타입(평)', '전용면적(㎡)', '공급면적(㎡)', '단지총세대수', '사용승인일',
        '매매 일반가(만원)', '매매 시세기준일', '시세구분']


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def main(src: str) -> None:
    wb = openpyxl.load_workbook(src, read_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = list(next(it))
    miss = [c for c in COLS if c not in head]
    if miss:
        sys.exit(f'엑셀 열이 다릅니다. 없는 열: {miss}')
    ix = {c: head.index(c) for c in COLS}

    cxs: dict[str, dict] = {}
    prices: list[dict] = []
    skipped = collections.Counter()
    for r in it:
        g = lambda c: r[ix[c]]  # noqa: E731
        sido_ko, sgg, jibun, name, sup = g('시도'), g('시군구'), g('지번주소'), g('단지명'), num(g('공급면적(㎡)'))
        sido = SIDO.get(sido_ko or '')
        if sido_ko == '전남광주통합특별시':  # 수집 표기: 광주 5개 구는 광주, 나머지 시·군은 전남으로 나눈다
            sido = 'gwangju' if (sgg or '').strip() in GWANGJU_GU else 'jeonnam'
        if not sido or not name or not sup:
            skipped['빈 줄·지역 미상'] += 1
            continue
        sgg = (sgg or '').strip()
        if sgg.startswith('강남구'):  # 수집 표기 '강남구 압구' 등
            sgg = '강남구'
        cid = hashlib.sha1(f'{sido}|{sgg}|{jibun}|{name}'.encode()).hexdigest()[:10]
        c = cxs.get(cid)
        if c is None:
            built = str(g('사용승인일') or '')[:4]
            c = cxs[cid] = {'id': cid, 'sido': sido, 'name': str(name), 'sgg': sgg, 'addr': (jibun or '').replace(sido_ko, '').strip(),
                            'hh': int(num(g('단지총세대수')) or 0), 'built': int(built) if built.isdigit() else 0, 'types': []}
        kind, mid = g('시세구분') or '', num(g('매매 일반가(만원)'))
        src_ = 'kb' if kind in OFFICIAL and mid else 'ai' if 'AI' in kind and mid else ''
        d = str(g('매매 시세기준일') or '')
        date = f'20{d[0:2]}-{d[3:5]}-{d[6:8]}' if src_ == 'kb' and len(d) == 8 else None
        c['types'].append({'sup': sup, 'ex': num(g('전용면적(㎡)')), 'py': int(num(g('타입(평)')) or 0), 'src': src_,
                           'price': int(mid * 10000) if src_ else 0, 'date': date})

    by_sido: dict[str, list] = collections.defaultdict(list)
    for cid, c in cxs.items():
        # 공급·전용면적이 완전히 같은 행은 한 타입으로 합친다(수집 시 같은 타입이 여러 줄로 나옴).
        # 남기는 순서: 정식 시세 > 추정 시세 > 시세 없음. 같으면 먼저 나온 줄.
        rank = {'kb': 2, 'ai': 1, '': 0}
        best: dict[tuple, dict] = {}
        for t in c['types']:
            k = (round(t['sup'], 2), round(t['ex'], 2) if t['ex'] else 0)
            if k not in best or rank[t['src']] > rank[best[k]['src']]:
                best[k] = t
        c['types'] = sorted(best.values(), key=lambda t: (t['sup'], t['ex'] or 0))
        seen = collections.Counter()
        out_types = []
        for t in c['types']:
            lab = f"{round(t['sup'])}㎡"
            seen[lab] += 1
            name = lab if seen[lab] == 1 else f'{lab}-{seen[lab]}'
            flag = 1 if t['src'] == 'kb' else 2 if t['src'] == 'ai' else 0
            out_types.append([name, round(t['sup'], 2), round(t['ex'], 2) if t['ex'] else 0, t['py'], flag])
            if flag:
                prices.append({'c': cid, 't': name, 'p': t['price'], 's': t['src'], 'd': t['date'] or ''})
        c['types'] = out_types
        by_sido[c.pop('sido')].append(c)

    PUB.mkdir(parents=True, exist_ok=True)
    for sido, items in by_sido.items():
        f = PUB / f'{sido}.json'
        old = {}
        if f.exists():
            for row in json.loads(f.read_text(encoding='utf-8'))['list']:
                old[row[0]] = row
        for c in items:
            old[c['id']] = [c['id'], c['name'], c['sgg'], c['addr'], c['hh'], c['built'], c['types']]
        rows = sorted(old.values(), key=lambda x: (x[2], x[1]))
        f.write_text(json.dumps({'v': 1, 'sido': sido, 'list': rows}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(f'{f.relative_to(ROOT)}: 단지 {len(rows)}개 ({len(items)}개 반영)')

    idx_f = PUB / 'index.json'
    idx = json.loads(idx_f.read_text(encoding='utf-8')) if idx_f.exists() else {'sidos': []}
    idx['sidos'] = sorted(set(idx['sidos']) | set(by_sido))
    idx_f.write_text(json.dumps(idx, ensure_ascii=False), encoding='utf-8')

    PRI.mkdir(exist_ok=True)
    pf = PRI / (pathlib.Path(src).stem + '.json')
    pf.write_text(json.dumps(prices, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    cnt = collections.Counter(p['s'] for p in prices)
    print(f'{pf.relative_to(ROOT)}: 가격 {len(prices)}줄 (정식 {cnt["kb"]}, 추정 {cnt["ai"]}) · 건너뜀 {dict(skipped)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
