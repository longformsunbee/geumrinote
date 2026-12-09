"""법원경매 용도별 매각가율(경락률) — 시·도별 최근 6개월 (매일 자동 갱신 작업에서 실행).

출처: 대법원 법원경매정보 > 매각통계 > 용도별 매각통계 (소재지 기준). 로그인 없이 공개된 통계.
  POST https://www.courtauction.go.kr/pgj/pgj164/selectRletCortDspslStats.on
  {"dma_search":{"searchType":"02","adongSdCd":"<시도코드>","startDate":"YYYYMM","endDate":"YYYYMM"}}
기간: 지난달까지 6개월(통계는 매달 1일에 전달까지 반영). 매각가율 = 매각가 합계 ÷ 감정가 합계 × 100.
강원·전북은 특별자치도 전환 전후 코드에 자료가 나뉘어 있어 합쳐서 다시 계산한다.

출력: src/data/auction-rates.json
사용: python scripts/fetch-auction-rates.py
"""
import json
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "auction-rates.json"
URL = "https://www.courtauction.go.kr/pgj/pgj164/selectRletCortDspslStats.on"
KST = timezone(timedelta(hours=9))

# 서버는 Accept 헤더가 없으면 500을 돌려준다
# 사이트 시도 id(src/lib/check.ts SIDO) → 법원경매 소재지 시도 코드
SIDO_CODES = {
    "seoul": ["11"], "busan": ["26"], "daegu": ["27"], "incheon": ["28"], "gwangju": ["29"], "daejeon": ["30"],
    "ulsan": ["31"], "sejong": ["36"], "gyeonggi": ["41"], "gangwon": ["42", "51"], "chungbuk": ["43"],
    "chungnam": ["44"], "jeonbuk": ["45", "52"], "jeonnam": ["46"], "gyeongbuk": ["47"], "gyeongnam": ["48"], "jeju": ["50"],
}
# 법원 통계 용도 코드 → 저장 이름
CATS = {
    "0": "apt", "222222": "villa", "33": "lot", "333333": "land", "55": "store", "555": "officetel",
    "5555": "neighborhood", "555555": "commercial", "666666": "etc", "999999": "all",
}


def months_window(today: datetime) -> tuple[str, str]:
    y, m = today.year, today.month - 1  # 지난달까지
    if m == 0:
        y, m = y - 1, 12
    end = f"{y}{m:02d}"
    sy, sm = y, m - 5
    while sm <= 0:
        sy, sm = sy - 1, sm + 12
    return f"{sy}{sm:02d}", end


def fetch(code: str, start: str, end: str) -> list[dict]:
    body = json.dumps({"dma_search": {"searchType": "02", "cortOfcCd": "", "adongSdCd": code, "adongSggCd": "",
                                       "startDate": start, "endDate": end}}).encode()
    req = urllib.request.Request(URL, data=body, method="POST", headers={
        "Content-Type": "application/json;charset=UTF-8", "Accept": "application/json", "User-Agent": "Mozilla/5.0 (compatible; geumrinote-data-update)",
        "Referer": "https://www.courtauction.go.kr/pgj/index.on"})
    with urllib.request.urlopen(req, timeout=40) as r:
        d = json.loads(r.read().decode("utf-8"))
    if d.get("status") != 200:
        raise RuntimeError(f"{code}: {d.get('message')}")
    return (d.get("data") or {}).get("rletCortDspslStats") or []


def main() -> int:
    now = datetime.now(KST)
    start, end = months_window(now)
    regions, basis = {}, ""
    for sido, codes in SIDO_CODES.items():
        agg: dict[str, dict] = {}
        for code in codes:
            for row in fetch(code, start, end):
                key = CATS.get(str(row.get("lclAuctnGdsUsgCd")))
                if not key:
                    continue
                basis = max(basis, str(row.get("frstInptDt") or ""))
                a = agg.setdefault(key, {"n": 0, "sold": 0, "appraisal": 0, "price": 0})
                a["n"] += int(row.get("auctnNum") or 0)
                a["sold"] += int(row.get("dspslNum") or 0)
                a["appraisal"] += int(row.get("aeeEvlGrsAmt") or 0)
                a["price"] += int(row.get("dspslGrsAmt") or 0)
            time.sleep(0.3)
        for a in agg.values():
            a["rate"] = round(a["price"] / a["appraisal"] * 100, 1) if a["appraisal"] > 0 and a["sold"] > 0 else None
        regions[sido] = agg
    with_data = [s for s, v in regions.items() if (v.get("all") or {}).get("sold", 0) > 0]
    if len(with_data) < 15:
        print(f"자료가 있는 시·도가 {len(with_data)}곳뿐입니다(15곳 미만) — 반영하지 않습니다")
        return 1
    out = {
        "checkedAt": now.strftime("%Y-%m-%d"),
        "source": "대법원 법원경매정보 용도별 매각통계(소재지 기준)",
        "period": {"from": f"{start[:4]}-{start[4:]}", "to": f"{end[:4]}-{end[4:]}"},
        "basisDate": f"{basis[:4]}-{basis[4:6]}-{basis[6:]}" if len(basis) == 8 else "",
        "regions": regions,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    s = regions["seoul"]
    print(f"{out['period']['from']}~{out['period']['to']} · 시·도 {len(with_data)}곳 · 서울 아파트 {s.get('apt', {}).get('rate')}% 상가 {s.get('store', {}).get('rate')}%")
    return 0


if __name__ == "__main__":
    sys.exit(main())
