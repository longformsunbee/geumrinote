# 수도권 밖 정비사업 구역 → src/data/redevelopment-national.json
# 출처: 공공데이터포털 "국토교통부_전국 도시정비사업 통합 데이터" (파일데이터 15160169, 로그인·인증키 없이 받음).
# 서울·경기·인천은 더 자세한 뱅크아파트 정비사업 추적표(redevelopment.json)를 쓰므로 여기서 뺀다.
# 실행: python scripts/fetch-redev-national.py
import csv, io, json, os, re, urllib.request, http.cookiejar

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'data', 'redevelopment-national.json')
PK, DPK = '15160169', 'uddi:4d7f16a9-b0fd-4d07-b266-d0ad82aeaf34'
PAGE = f'https://www.data.go.kr/data/{PK}/fileData.do'
SKIP = {'서울특별시', '경기도', '인천광역시'}
SHORT = {'부산광역시': '부산', '대구광역시': '대구', '광주광역시': '광주', '대전광역시': '대전', '울산광역시': '울산', '세종특별자치시': '세종',
         '강원특별자치도': '강원', '충청북도': '충북', '충청남도': '충남', '전북특별자치도': '전북', '전라남도': '전남',
         '경상북도': '경북', '경상남도': '경남', '제주특별자치도': '제주'}

op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
op.addheaders = [('User-Agent', 'Mozilla/5.0'), ('Referer', PAGE)]
meta = json.loads(op.open(f'https://www.data.go.kr/tcs/dss/selectFileDataDownload.do?publicDataPk={PK}&publicDataDetailPk={DPK}&fileDetailSn=1', timeout=60).read())
name = meta['dataSetFileDetailInfo'].get('dataNm') or ''
raw = op.open(f"https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId={meta['atchFileId']}&fileDetailSn=1&dataNm=x", timeout=120).read()
rows = list(csv.reader(io.StringIO(raw.decode('cp949'))))
head, rows = rows[0], rows[1:]
assert head[:4] == ['시도', '시군구', '구역명칭', '현 사업추진단계'], head

strip = lambda s: re.sub(r'^\d+\)', '', (s or '').strip()).strip() or None
m = re.search(r'(\d{4})(\d{2})(\d{2})', name)  # 파일 이름 끝 _YYYYMMDD = 자료 기준일
as_of = f'{m.group(1)}-{m.group(2)}-{m.group(3)}' if m else None
out, n = [], 0
for r in rows:
    if r[0] in SKIP or not r[2].strip():
        continue
    n += 1
    hh = re.sub(r'\D', '', r[6]) if len(r) > 6 else ''
    out.append({
        'id': f"{SHORT.get(r[0], r[0])}-n{n}", 'sido': SHORT.get(r[0], r[0]), 'gu': r[1].strip() or None, 'kind': strip(r[4]),
        'name': r[2].strip(), 'lot': None, 'stage': strip(r[3]),
        'dates': {k: None for k in ('union', 'permit', 'builderPick', 'mgmt', 'lenderPick', 'relocation', 'construction', 'completion')},
        'builder': None, 'lender': None, 'nextNeed': None, 'sourceUrl': PAGE, 'checkedAt': as_of,
        'households': int(hh) if hh else None, 'operator': strip(r[5]),
    })
json.dump({'checkedAt': as_of, 'source': '국토교통부 전국 도시정비사업 통합 데이터 (공공데이터포털)', 'sourceUrl': PAGE, 'projects': out},
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'전체 {len(rows)}곳 중 수도권 밖 {len(out)}곳 저장 (기준일 {as_of})')
