"""코픽스(신규취급액·잔액·신 잔액·단기) — 매일 자동 갱신 작업에서 실행 (2026-12-15).

출처: 은행연합회 소비자포털 COFIX 공시 (https://portal.kfb.or.kr/compare/cofix.php).
모든 COFIX는 공시일 오후 3시에 올라오므로, 아침 6시 실행이면 전날까지 공시된 값이 반영된다.
- 공시일이 저장된 값보다 새로우면 값·직전 대비·공시일·표시 문구를 고친다.
- 신규취급액 코픽스가 새로 공시되면 코픽스 추이(cofixTrend)에 대상월(공시 전달)을 더하고,
  meta.json의 다음 코픽스 공시일도 고친다.
- 공시 페이지를 제대로 읽었으면 값이 그대로여도 indicators.json 확인일(checkedAt)을 오늘로 바꾼다.
- 같은 공시일인데 값이 다르거나, 네 가지 중 하나라도 못 읽으면 파일을 건드리지 않고 실패(1)로 끝난다.
"""
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from rate_sources import kfb_cofix

DATA = Path(__file__).resolve().parent.parent / "src" / "data"
IND = DATA / "indicators.json"
META = DATA / "meta.json"


def main() -> int:
    try:
        live = kfb_cofix()
    except Exception as e:  # 네트워크·형식 변경
        print("코픽스 공시를 읽지 못했습니다:", e)
        return 1

    ind = json.loads(IND.read_text(encoding="utf-8"))
    meta = json.loads(META.read_text(encoding="utf-8"))
    items = {i["id"]: i for i in ind["items"]}
    changed = []
    for key, v in live.items():
        item = items.get(key)
        if item is None:
            print("indicators.json에 항목이 없습니다:", key)
            return 1
        if v["date"] < item["announcedAt"]:
            continue
        if v["date"] == item["announcedAt"]:
            if abs(v["value"] - item["value"]) > 1e-9:
                print("같은 공시일인데 값이 다릅니다", key, item["value"], v)
                return 1
            continue
        item["change"] = round(v["value"] - item["value"], 2)
        item["value"] = v["value"]
        item["announcedAt"] = v["date"]
        item["label"] = f"{v['date'][5:7]}.{v['date'][8:10]} 공시"
        changed.append(f"{key} {v['date']} {v['value']}% ({item['change']:+.2f}%p)")

    if any(c.startswith("cofix_new ") for c in changed):
        d = date.fromisoformat(live["cofix_new"]["date"])
        month = f"{d.year - 1}-12" if d.month == 1 else f"{d.year}-{d.month - 1:02d}"
        if not any(p["month"] == month for p in ind["cofixTrend"]):
            ind["cofixTrend"].append({"month": month, "new": live["cofix_new"]["value"], "balance": live["cofix_balance"]["value"]})
        for n in meta["nextDisclosures"]:
            if n["id"] == "cofix":
                n["date"] = live["cofix_new"]["next"]

    # 공시 페이지를 읽어 대조했으므로 값이 그대로여도 확인일은 오늘로 둔다(사이트의 'O월 O일 확인')
    ind["checkedAt"] = datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    IND.write_text(json.dumps(ind, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    META.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("코픽스 반영:", "; ".join(changed) if changed else "새 공시 없음(확인일만 갱신)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
