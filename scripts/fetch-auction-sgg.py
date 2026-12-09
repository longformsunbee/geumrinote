"""법원경매 용도별 매각가율(경락률) — 시·군·구별 최근 6개월 (매일 자동 갱신 작업에서 실행, 기간이 바뀐 달에만 다시 받음).

출처: 대법원 법원경매정보 > 매각통계 > 용도별 매각통계 (소재지 기준). 로그인 없이 공개된 통계.
  시·군·구 목록: POST /pgj/pgjComm/selectAdong.on {"dma_aDong_search":{"ty":"2","adongSdCd":"<시도코드>"}}
  통계:        POST /pgj/pgj164/selectRletCortDspslStats.on (adongSggCd 에 시·군·구 코드)
- 구가 있는 시(수원시 장안구 등)는 시 코드에 자료가 없어 구 자료를 더해 시 하나로 본다.
- 이름이 같은 코드(옛 코드·특별자치도 전환 전후)는 더한다. 6개월 동안 경매가 한 건도 없던 이름(폐지된 시·군 등)은 뺀다.
- 사업자금(아파트·주택이 아닌 부동산) 결과에서 세부 품목별 경락률로 상호금융(신협·새마을금고) 담보비율을 정하는 데 쓴다.

출력: src/data/auction-sgg.json
사용: python scripts/fetch-auction-sgg.py [--force]
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module

base = import_module("fetch-auction-rates")  # 같은 폴더의 시·도 스크립트 (코드표·기간 계산 공유)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "auction-sgg.json"
ADONG = "https://www.courtauction.go.kr/pgj/pgjComm/selectAdong.on"
# 시·군·구 단위에선 상위 분류도 함께 둔다 (세부 분류 건수가 적을 때 쓰도록)
KEEP = {"33": "lot", "333": "forest", "3333": "farm", "33333": "landetc", "333333": "land",
        "55": "store", "555": "officetel", "5555": "neighborhood", "55555": "bldgetc", "555555": "commercial", "999999": "all"}


def post(url: str, body: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={
        "Content-Type": "application/json;charset=UTF-8", "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; geumrinote-data-update)", "Referer": "https://www.courtauction.go.kr/pgj/index.on"})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                d = json.loads(r.read().decode("utf-8"))
            if d.get("status") != 200:
                raise RuntimeError(d.get("message"))
            return d.get("data") or {}
        except Exception:
            if i == 2:
                raise
            time.sleep(2)
    return {}


def stats(sd: str, sgg: str, start: str, end: str) -> list[dict]:
    return post(base.URL, {"dma_search": {"searchType": "02", "cortOfcCd": "", "adongSdCd": sd, "adongSggCd": sgg,
                                          "startDate": start, "endDate": end}}).get("rletCortDspslStats") or []


# 옛 이름(시 승격·통합·개칭 전 사건이 옛 코드로 남아 있음) → 지금 이름. None 이면 다른 시·도로 넘어가 버린다
ALIAS = {
    "incheon": {"남구": "미추홀구"},
    "gyeonggi": {"안성군": "안성시", "평택군": "평택시", "여주군": "여주시", "포천군": "포천시"},
    "gangwon": {"강릉군": "강릉시"},
    "chungbuk": {"청원군": "청주시"},
    "chungnam": {"연기군": None, "당진군": "당진시"},
    "sejong": {"없음": "세종시"},
}


def kind_of(name: str) -> str:
    return "gun" if name.endswith("군") else "gu" if name.endswith("구") else "si"


def main() -> int:
    force = "--force" in sys.argv
    now = base.datetime.now(base.KST)
    start, end = base.months_window(now)
    period = {"from": f"{start[:4]}-{start[4:]}", "to": f"{end[:4]}-{end[4:]}"}
    if OUT.exists() and not force:
        old = json.loads(OUT.read_text(encoding="utf-8"))
        if old.get("period") == period:
            print(f"{period['from']}~{period['to']} 자료가 이미 있습니다 — 건너뜁니다")
            return 0
    regions: dict[str, dict] = {}
    calls = 0
    for sido, codes in base.SIDO_CODES.items():
        names: dict[str, dict] = {}
        for sd in codes:
            for x in post(ADONG, {"dma_aDong_search": {"ty": "2", "adongSdCd": sd}}).get("result") or []:
                code, nm = str(x.get("adongSggCd") or ""), str(x.get("adongSggNm") or "").strip()
                if not code or not nm or "테스트" in nm:
                    continue
                top = nm.split(" ")[0]  # '수원시 장안구' → '수원시'
                alias = ALIAS.get(sido, {})
                if top in alias:
                    if alias[top] is None:
                        continue
                    top = alias[top]
                agg = names.setdefault(top, {"kind": kind_of(top), "cats": {}})
                for row in stats(sd, code, start, end):
                    key = KEEP.get(str(row.get("lclAuctnGdsUsgCd")))
                    if not key:
                        continue
                    c = agg["cats"].setdefault(key, {"n": 0, "sold": 0, "appraisal": 0, "price": 0})
                    c["n"] += int(row.get("auctnNum") or 0)
                    c["sold"] += int(row.get("dspslNum") or 0)
                    c["appraisal"] += int(row.get("aeeEvlGrsAmt") or 0)
                    c["price"] += int(row.get("dspslGrsAmt") or 0)
                calls += 1
                time.sleep(0.25)
        out: dict[str, dict] = {}
        for nm, agg in sorted(names.items()):
            if (agg["cats"].get("all") or {}).get("n", 0) == 0:
                continue  # 6개월 동안 경매가 없던 이름(폐지된 시·군 등)
            # 시·도 단위로 다시 더할 수 있게 매각 건수(s)·감정가 합계(a)·매각가 합계(p)를 만원 단위로 둔다
            cats = {k: {"s": c["sold"], "a": c["appraisal"] // 10000, "p": c["price"] // 10000}
                    for k, c in agg["cats"].items() if c["sold"] > 0}
            out[nm] = {"kind": agg["kind"], "cats": cats}
        regions[sido] = out
    total = sum(len(v) for v in regions.values())
    if total < 200:
        print(f"시·군·구가 {total}곳뿐입니다(200곳 미만) — 반영하지 않습니다")
        return 1
    OUT.write_text(json.dumps({"checkedAt": now.strftime("%Y-%m-%d"), "source": "대법원 법원경매정보 용도별 매각통계(소재지 기준)",
                               "period": period, "regions": regions}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{period['from']}~{period['to']} · 시·군·구 {total}곳 · 요청 {calls}회")
    return 0


if __name__ == "__main__":
    sys.exit(main())
