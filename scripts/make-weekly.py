"""주간 금리 브리핑 새 호 만들기 — 매일 자동 갱신 작업에서 실행, 월요일에 한 호 (2026-12-15 운영자 결정).

이번 주 월요일 이후 호가 아직 없으면 src/data/weekly.json 맨 앞에 새 호를 넣는다(월요일 실행이 빠지면 그 주 다음 실행에서 만든다).
- 금융채 5년물·1년물: 금융투자협회 채권시가평가(은행채 AAA, 평가사 5곳 평균)에서 직접 받는다.
- 코픽스·기준금리: indicators.json(fetch-cofix.py 가 먼저 갱신) 값을 쓴다.
- 직전 값(prev)은 지난 호의 이번 값(curr)을 이어받는다.
- 문장은 값의 변화만 정해진 틀로 쓴다(전망·권유 없음, 금지어 없음). 일정은 공시 페이지의 다음 공시일과 지난 호 일정 중 남은 것.
금융채 새 값을 못 받거나 범위를 벗어나면 파일을 건드리지 않고 실패(1)로 끝난다.

사용: python scripts/make-weekly.py [--date YYYY-MM-DD] [--out 파일]   (--date 는 시험용)
"""
import argparse
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from rate_sources import BOND_COL, kfb_cofix, kofia_day

DATA = Path(__file__).resolve().parent.parent / "src" / "data"
WEEKLY = DATA / "weekly.json"
IND = DATA / "indicators.json"
META = DATA / "meta.json"

KOFIA = "금융투자협회 채권정보센터 (은행채 무보증 AAA, 민평 5사 평균)"
KFB = ("은행연합회 COFIX 공시", "https://portal.kfb.or.kr/compare/cofix.php")
SPEC = [  # id, 이름, 연동 대출, 출처, 주소
    ("cofix_new", "신규 코픽스", "신규 변동형 주택담보대출(6개월·12개월 변동)", *KFB),
    ("bankbond5", "금융채 5년물", "혼합형(5년 고정) 주택담보대출", KOFIA, "https://www.kofiabond.or.kr"),
    ("bankbond1", "금융채 1년물", "금융채 연동 신용대출 등 단기 변동 상품", KOFIA, "https://www.kofiabond.or.kr"),
    ("cofix_short", "단기 코픽스", "3개월 변동 등 단기 변동금리 대출", *KFB),
    ("base", "한국은행 기준금리", "시중 금리 전반의 출발점", "한국은행", "https://www.bok.or.kr"),
]
TIPS = [
    "변동형은 코픽스, 혼합형은 금융채 5년물을 따라갑니다. 금리 숫자만 비교하기보다 각 상품이 어떤 지표를 따라가는지, 금리가 언제 다시 바뀌는지를 함께 확인해 보세요.",
    "지표가 며칠 사이 움직이는 주에는 같은 상품이라도 신청한 날에 따라 안내받는 금리가 다를 수 있어요. 대출 실행 전에 적용 금리를 은행에 다시 확인해 두면 좋아요.",
    "변동형 대출은 금리 변경 주기(3개월·6개월·12개월)마다 그때의 지표로 금리가 다시 정해집니다. 내 대출의 다음 금리 변경일을 알아 두면 이자 변화를 미리 가늠하기 쉬워요.",
    "같은 지표를 따라가도 은행마다 가산금리와 우대금리가 달라 실제 금리는 차이가 납니다. 은행별 금리는 금리공감 은행별 비교표에서 함께 볼 수 있어요.",
]


def md(s: str) -> str:
    y, m, d = map(int, s.split("-"))
    return f"{m}.{d:02d}"


def kday(s: str) -> str:
    y, m, d = map(int, s.split("-"))
    return f"{m}월 {d}일"


def pct(i: str, v: float) -> str:
    return f"{v:.3f}" if i.startswith("bankbond") else f"{v:.2f}"


def gap(a: float, b: float) -> float:
    return round(b - a, 3)


def amt(i: str, d: float) -> str:
    return f"{abs(d):.3f}" if i.startswith("bankbond") else f"{abs(d):.2f}"


def bonds(since: date, until: date) -> list[tuple[str, float, float]]:
    """since~until 영업일의 (날짜, 5년물, 1년물). 값이 없는 날은 뺀다."""
    out = []
    d = since
    while d <= until:
        if d.weekday() < 5:
            row = kofia_day(d.strftime("%Y%m%d"))
            if row and BOND_COL["bankbond5"] in row and BOND_COL["bankbond1"] in row:
                out.append((d.isoformat(), row[BOND_COL["bankbond5"]], row[BOND_COL["bankbond1"]]))
        d += timedelta(days=1)
    return out


def build(today: date) -> dict | None:
    weekly = json.loads(WEEKLY.read_text(encoding="utf-8"))
    last = weekly["issues"][0]
    monday = today - timedelta(days=today.weekday())
    if last["id"] >= monday.isoformat():
        print("이번 주 호가 이미 있습니다:", last["id"])
        return None
    ind = {i["id"]: i for i in json.loads(IND.read_text(encoding="utf-8"))["items"]}
    meta = json.loads(META.read_text(encoding="utf-8"))
    before = {x["id"]: x for x in last["indicators"]}

    week_from = last["weekTo"]
    series = bonds(date.fromisoformat(last["weekFrom"]), today)
    if not series:
        raise RuntimeError("금융채 값을 하나도 받지 못했습니다")
    for _, v5, v1 in series:
        if not (0.5 <= v5 <= 15 and 0.5 <= v1 <= 15):
            raise RuntimeError(f"금융채 값이 범위를 벗어났습니다: {series}")
    latest = series[-1]
    if latest[0] <= (before.get("bankbond5", {}).get("currDate") or week_from):
        raise RuntimeError(f"지난 호 뒤로 새 금융채 값이 없습니다 (마지막 {latest[0]})")

    def bond_at(day: str, col: int) -> tuple[float, str] | None:
        rows = [r for r in series if r[0] <= day]
        return (rows[-1][col], rows[-1][0]) if rows else None

    rows = []
    for i, name, links, src, url in SPEC:
        if i.startswith("bankbond"):
            col = 1 if i == "bankbond5" else 2
            curr, cd = latest[col], latest[0]
            b = before.get(i)
            if b and b.get("curr") is not None:
                prev, pd = b["curr"], b["currDate"]
            else:
                p = bond_at(week_from, col)
                prev, pd = p if p else (None, None)
        else:
            it = ind[i]
            # 기준금리는 그 주에 확인한 날로 적는다(결정일은 '연동 대출' 칸에 따로 적는다)
            curr, cd = it["value"], (today.isoformat() if i == "base" else it["announcedAt"])
            b = before.get(i)
            if b and b.get("curr") is not None:
                prev, pd = b["curr"], b["currDate"]
            else:
                prev, pd = round(it["value"] - it["change"], 3), None
        if i == "base":
            links = f"시중 금리 전반의 출발점 ({md(ind['base']['announcedAt'])} 결정)"
        rows.append(dict(id=i, name=name, unit="%", prev=prev, prevDate=pd, curr=curr, currDate=cd,
                         links=links, source=src, sourceUrl=url))
    R = {r["id"]: r for r in rows}

    def moved(i: str) -> float:
        r = R[i]
        return 0.0 if r["prev"] is None else gap(r["prev"], r["curr"])

    def fresh(i: str) -> bool:  # 지난 호 뒤로 새로 공시·결정됐나
        at = ind["base"]["announcedAt"] if i == "base" else R[i]["currDate"]
        return R[i]["prev"] is not None and at > week_from

    updown = lambda d, a, b: a if d > 0 else b  # noqa: E731

    # 제목
    parts = []
    if fresh("base") and moved("base"):
        parts.append(f"기준금리 연 {pct('base', R['base']['curr'])}%로 {updown(moved('base'), '인상', '인하')}")
    if fresh("cofix_new") and moved("cofix_new"):
        d = moved("cofix_new")
        parts.append(f"신규 코픽스 {pct('cofix_new', R['cofix_new']['curr'])}%로 {amt('cofix_new', d)}%p {updown(d, '상승', '하락')}")
    d5 = moved("bankbond5")
    b5 = pct("bankbond5", R["bankbond5"]["curr"])
    parts.append(f"금융채 5년물은 {b5}%로 {updown(d5, '올라', '내려')}" if d5 else f"금융채 5년물은 {b5}%로 제자리")
    if len(parts) == 1:
        parts[0] = (f"금융채 5년물, 한 주 동안 {amt('bankbond5', d5)}%p {updown(d5, '올라', '내려')} {b5}%"
                    if d5 else f"금융채 5년물 {b5}%, 한 주 전과 같은 수준")
    headline = ", ".join(parts[:2])

    # 요약
    sents = []
    if fresh("base") and moved("base"):
        sents.append(f"한국은행 기준금리가 {kday(ind['base']['announcedAt'])} 연 {pct('base', R['base']['curr'])}%로 {updown(moved('base'), '올랐습니다', '내렸습니다')}.")
    if fresh("cofix_new"):
        d = moved("cofix_new")
        tail = f"직전 공시보다 {amt('cofix_new', d)}%p {updown(d, '올랐습니다', '내렸습니다')}" if d else "직전 공시와 같습니다"
        sents.append(f"{kday(R['cofix_new']['currDate'])} 공시된 신규취급액 코픽스는 {pct('cofix_new', R['cofix_new']['curr'])}%로 {tail}.")
    r5 = R["bankbond5"]
    if d5:
        sents.append(f"금융채 5년물은 {kday(r5['prevDate'])} {pct('bankbond5', r5['prev'])}%에서 {kday(r5['currDate'])} {b5}%로 {amt('bankbond5', d5)}%p {updown(d5, '올랐습니다', '내렸습니다')}.")
    else:
        sents.append(f"금융채 5년물은 {kday(r5['currDate'])} {b5}%로 한 주 전과 같은 수준입니다.")
    if fresh("cofix_short") and len(sents) < 3:
        d = moved("cofix_short")
        tail = f"{amt('cofix_short', d)}%p {updown(d, '올랐습니다', '내렸습니다')}" if d else "지난 공시와 같습니다"
        sents.append(f"단기 코픽스는 {kday(R['cofix_short']['currDate'])} 공시에서 {pct('cofix_short', R['cofix_short']['curr'])}%로 {tail}.")
    summary = " ".join(sents[:3])

    # 해설
    pts = []
    week = [r for r in series if r[0] > (r5["prevDate"] or week_from)]
    hi = max(week, key=lambda r: r[1])
    lo = min(week, key=lambda r: r[1])
    pts.append({
        "title": f"금융채 5년물이 한 주 동안 {amt('bankbond5', d5)}%p {updown(d5, '올랐어요', '내렸어요')}" if d5 else "금융채 5년물은 한 주 전과 같은 수준이에요",
        "body": (f"{kday(r5['prevDate'])} {pct('bankbond5', r5['prev'])}%에서 {kday(r5['currDate'])} {b5}%가 됐습니다. "
                 + (f"이 기간 가장 높았던 날은 {kday(hi[0])} {hi[1]:.3f}%, 가장 낮았던 날은 {kday(lo[0])} {lo[1]:.3f}%입니다. " if hi[0] != lo[0] else "")
                 + "혼합형(5년 고정) 주담대 금리는 이 지표를 바탕으로 정해지므로, 신청한 날에 따라 안내받는 금리가 다를 수 있어요."),
    })
    if fresh("cofix_new"):
        d = moved("cofix_new")
        nb = ind["cofix_balance"]
        nn = ind["cofix_new_balance"]
        extra = ""
        if nb["announcedAt"] == R["cofix_new"]["currDate"] and nn["announcedAt"] == R["cofix_new"]["currDate"]:
            extra = (f" 잔액 기준은 {pct('x', nb['value'] - nb['change'])}% → {pct('x', nb['value'])}%, "
                     f"신 잔액 기준은 {pct('x', nn['value'] - nn['change'])}% → {pct('x', nn['value'])}%입니다.")
        pts.append({
            "title": f"신규 코픽스가 {pct('cofix_new', R['cofix_new']['curr'])}%로 {amt('cofix_new', d)}%p {updown(d, '올랐어요', '내렸어요')}" if d else f"신규 코픽스는 {pct('cofix_new', R['cofix_new']['curr'])}%로 지난달과 같아요",
            "body": (f"{kday(R['cofix_new']['currDate'])} 공시에서 신규취급액 기준이 {pct('x', R['cofix_new']['prev'])}% → {pct('x', R['cofix_new']['curr'])}%가 됐습니다.{extra} "
                     "코픽스에 연동된 변동형 주담대는 새로 받거나 다음 금리 변경일이 오면 이 값이 반영됩니다."),
        })
    if fresh("cofix_short"):
        d = moved("cofix_short")
        rs = R["cofix_short"]
        pts.append({
            "title": f"단기 코픽스는 {pct('x', rs['curr'])}%로 {amt('x', d)}%p {updown(d, '올랐어요', '내렸어요')}" if d else f"단기 코픽스는 {pct('x', rs['curr'])}%로 지난 공시와 같아요",
            "body": f"{kday(rs['currDate'])} 공시에서 {pct('x', rs['prev'])}% → {pct('x', rs['curr'])}%가 됐습니다. 단기 코픽스는 매주 수요일 공시됩니다.",
        })
    if fresh("base") and moved("base"):
        rb = R["base"]
        pts.insert(0, {
            "title": f"한국은행 기준금리가 연 {pct('x', rb['curr'])}%로 바뀌었어요",
            "body": f"{kday(ind['base']['announcedAt'])} 결정으로 연 {pct('x', rb['prev'])}% → {pct('x', rb['curr'])}%가 됐습니다. 코픽스와 금융채 금리도 이 결정을 반영해 움직입니다.",
        })

    # 일정
    t = today.isoformat()
    sched = []
    try:
        live = kfb_cofix()
        nxt_short, nxt_month = live["cofix_short"]["next"], live["cofix_new"]["next"]
    except Exception as e:  # 일정만 못 읽으면 계산값으로 채운다
        print("다음 공시일을 읽지 못해 계산값을 씁니다:", e)
        nxt_short = (today + timedelta(days=(2 - today.weekday()) % 7 or 7)).isoformat()
        nxt_month = next((n["date"] for n in meta["nextDisclosures"] if n["id"] == "cofix"), None)
    if nxt_short and nxt_short > t:
        sched.append({"date": nxt_short, "title": "단기 코픽스 공시", "desc": "매주 수요일 은행연합회 공시"})
    if nxt_month and nxt_month > t:
        d = date.fromisoformat(nxt_month)
        target = 12 if d.month == 1 else d.month - 1
        sched.append({"date": nxt_month, "title": f"코픽스 공시 ({target}월 대상월)", "desc": "신규취급액·잔액·신 잔액 코픽스, 변동형 주담대 기준"})
    kfb = next((n["date"] for n in meta["nextDisclosures"] if n["id"] == "kfb"), None)
    if kfb and kfb > t:
        sched.append({"date": kfb, "title": "은행별 가계대출 금리 공시", "desc": "은행연합회 공시, 금리공감 은행별 비교표 갱신"})
    for s in last.get("schedule", []):
        if s["date"] > t and "한국은행" in s["title"]:
            sched.append(s)
    seen, schedule = set(), []
    for s in sorted(sched, key=lambda s: s["date"]):
        if (s["date"], s["title"]) not in seen:
            seen.add((s["date"], s["title"]))
            schedule.append(s)

    first = series[0][0]
    return {
        "id": t, "weekFrom": week_from, "weekTo": t, "publishedAt": t,
        "headline": headline, "summary": summary, "indicators": rows,
        "series": {"name": "금융채 5년물", "note": f"{md(first)} ~ {md(latest[0])} 영업일 기준 (%)",
                   "points": [{"date": d, "value": v} for d, v, _ in series]},
        "points": pts[:3],
        "schedule": schedule[:4],
        "tip": TIPS[today.isocalendar().week % len(TIPS)],
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--date")
    ap.add_argument("--out")
    a = ap.parse_args()
    today = date.fromisoformat(a.date) if a.date else datetime.now(timezone(timedelta(hours=9))).date()
    try:
        issue = build(today)
    except Exception as e:
        print("주간 금리 브리핑을 만들지 못했습니다:", e)
        return 1
    if issue is None:
        return 0
    weekly = json.loads(WEEKLY.read_text(encoding="utf-8"))
    weekly["issues"].insert(0, issue)
    out = Path(a.out) if a.out else WEEKLY
    out.write_text(json.dumps(weekly, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"주간 금리 브리핑 {issue['id']}호: {issue['headline']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
