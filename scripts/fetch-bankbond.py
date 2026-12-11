"""금융채 5년물(은행채 무보증 AAA, 평가사 평균) — 매일 자동 갱신 작업에서 실행.

출처: 금융투자협회 채권정보센터 > 시가평가 > 채권시가평가수익률(일자별), 평가사 평균(`23.1.9~) + 평가사 5곳.
시가평가는 평가사가 그날 18시 이후 올리므로, 아침 6시 실행이면 직전 영업일 값이 최신이다.
가장 최근 값과 그 직전 영업일 값을 찾아 indicators.json의 bankbond5(값·전일 대비·기준일·표시 문구)만 고친다.
값을 못 받거나 범위를 벗어나면 파일을 건드리지 않고 실패(1)로 끝난다.
"""
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "indicators.json"
URL = "https://www.kofiabond.or.kr/proframeWeb/XMLSERVICES/"
ROW = "5030110"   # 금융채 I(은행채) 무보증 AAA
COL = "val10"     # 잔존 5년 (getHeadList: val1=3m … val10=5y)
EVALUATORS = ["A10002", "A10003", "A10004", "A10005", "A10006"]  # 나이스·한국·KIS·에프앤·이지


def fetch_day(day: str) -> float | None:
    vals = "".join(f"<val{i}>{c}</val{i}>" for i, c in enumerate(EVALUATORS, 1))
    body = (
        '<?xml version="1.0" encoding="utf-8"?><message><proframeHeader>'
        "<pfmAppName>BIS-KOFIABOND</pfmAppName><pfmSvcName>BISBndSrtPrcSrchSO</pfmSvcName>"
        "<pfmFnName>selectDay</pfmFnName></proframeHeader><systemHeader></systemHeader>"
        f"<BISBndSrtPrcDayDTO><standardDt>{day}</standardDt><reportCompCd>A20000</reportCompCd>"
        f"<applyGbCd>C00</applyGbCd>{vals}</BISBndSrtPrcDayDTO></message>"
    )
    req = urllib.request.Request(URL, data=body.encode(), headers={
        "Content-Type": "text/xml; charset=UTF-8", "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.kofiabond.or.kr/"})
    xml = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    for block in re.findall(r"<BISBndSrtPrcDayDTO>(.*?)</BISBndSrtPrcDayDTO>", xml, re.S):
        if f"<sigaBrnCd>{ROW}<" in block:
            m = re.search(rf"<{COL}>([\d.]+)</{COL}>", block)
            return float(m.group(1)) if m else None
    return None


def main() -> int:
    today = datetime.now(timezone(timedelta(hours=9))).date()
    found: list[tuple[str, float]] = []
    for back in range(0, 15):
        d = today - timedelta(days=back)
        if d.weekday() >= 5:
            continue
        v = fetch_day(d.strftime("%Y%m%d"))
        if v is not None:
            found.append((d.isoformat(), v))
            if len(found) == 2:
                break
    if len(found) < 2:
        print("금융채 5년물 값을 찾지 못했습니다", found)
        return 1
    (day, val), (_, prev) = found
    if not 0.5 <= val <= 15 or not 0.5 <= prev <= 15:
        print("값이 범위를 벗어났습니다", found)
        return 1

    data = json.loads(OUT.read_text(encoding="utf-8"))
    item = next((i for i in data["items"] if i["id"] == "bankbond5"), None)
    if item is None:
        print("indicators.json에 bankbond5 항목이 없습니다")
        return 1
    if item.get("announcedAt") and item["announcedAt"] > day:
        print("저장된 값이 더 최근입니다", item["announcedAt"], day)
        return 0
    item["value"] = val
    item["change"] = round(val - prev, 3)
    item["announcedAt"] = day
    item["label"] = f"{day[5:7]}.{day[8:10]} 은행채 AAA 시가평가"
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"금융채 5년물 {day} {val}% (전일 {prev}%, {item['change']:+.3f}%p)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
