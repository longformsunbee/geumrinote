"""금리 지표 원본 읽기 (fetch-bankbond.py · fetch-cofix.py · make-weekly.py 공용).

- 금융투자협회 채권정보센터 > 채권시가평가수익률(일자별): 은행채 무보증 AAA, 평가사 5곳 평균
- 은행연합회 소비자포털 COFIX 공시 페이지: 최근 공시값·공시일·다음 공시일
"""
import re
import urllib.request
from datetime import date

KOFIA_URL = "https://www.kofiabond.or.kr/proframeWeb/XMLSERVICES/"
KOFIA_ROW = "5030110"  # 금융채 I(은행채) 무보증 AAA
EVALUATORS = ["A10002", "A10003", "A10004", "A10005", "A10006"]  # 나이스·한국·KIS·에프앤·이지
# getHeadList: val1=3개월, val2=6개월, val3=9개월, val4=1년 … val10=5년
BOND_COL = {"bankbond1": "val4", "bankbond5": "val10"}

KFB_URL = "https://portal.kfb.or.kr/compare/cofix.php"
KFB_NAMES = {"신규취급액기준": "cofix_new", "잔액기준": "cofix_balance", "신 잔액기준": "cofix_new_balance", "단기": "cofix_short"}


def kofia_day(day: str) -> dict[str, float] | None:
    """day=YYYYMMDD. 그날 은행채 AAA 만기별 수익률(val1..val14). 값이 없는 날(휴일·아직 안 올라옴)은 None."""
    vals = "".join(f"<val{i}>{c}</val{i}>" for i, c in enumerate(EVALUATORS, 1))
    body = (
        '<?xml version="1.0" encoding="utf-8"?><message><proframeHeader>'
        "<pfmAppName>BIS-KOFIABOND</pfmAppName><pfmSvcName>BISBndSrtPrcSrchSO</pfmSvcName>"
        "<pfmFnName>selectDay</pfmFnName></proframeHeader><systemHeader></systemHeader>"
        f"<BISBndSrtPrcDayDTO><standardDt>{day}</standardDt><reportCompCd>A20000</reportCompCd>"
        f"<applyGbCd>C00</applyGbCd>{vals}</BISBndSrtPrcDayDTO></message>"
    )
    req = urllib.request.Request(KOFIA_URL, data=body.encode(), headers={
        "Content-Type": "text/xml; charset=UTF-8", "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.kofiabond.or.kr/"})
    xml = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    for block in re.findall(r"<BISBndSrtPrcDayDTO>(.*?)</BISBndSrtPrcDayDTO>", xml, re.S):
        if f"<sigaBrnCd>{KOFIA_ROW}<" in block:
            return {k: float(v) for k, v in re.findall(r"<(val\d+)>([\d.]+)</val\d+>", block)}
    return None


def _ymd(y: str, m: str, d: str) -> str:
    return date(int(y), int(m), int(d)).isoformat()


def kfb_cofix() -> dict[str, dict]:
    """{'cofix_new': {'value': 3.74, 'date': '2026-12-15', 'next': '2027-01-15'}, ...} 네 가지가 다 있어야 돌려준다."""
    req = urllib.request.Request(KFB_URL, headers={"User-Agent": "Mozilla/5.0"})
    raw = urllib.request.urlopen(req, timeout=30).read()
    text = raw.decode("cp949", errors="replace")  # 페이지 일부에 cp949 밖 글자가 섞여 있다
    text = re.sub(r"<script.*?</script>", " ", text, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text)
    pat = re.compile(
        r"(신규취급액기준|신 잔액기준|잔액기준|단기) COFIX 공시일 : (\d{4})\. (\d{1,2})\. (\d{1,2})\. ([\d.]+)% "
        r"다음 공시일 : (\d{4})\. (\d{1,2})\. (\d{1,2})\.")
    out: dict[str, dict] = {}
    for m in pat.finditer(text):
        key = KFB_NAMES[m.group(1)]
        if key in out:
            continue
        out[key] = {"value": float(m.group(5)), "date": _ymd(*m.group(2, 3, 4)), "next": _ymd(*m.group(6, 7, 8))}
    missing = set(KFB_NAMES.values()) - set(out)
    if missing:
        raise RuntimeError(f"COFIX 공시 페이지에서 찾지 못한 항목: {sorted(missing)}")
    for k, v in out.items():
        if not 0.5 <= v["value"] <= 15:
            raise RuntimeError(f"COFIX 값이 범위를 벗어났습니다: {k} {v}")
    return out
