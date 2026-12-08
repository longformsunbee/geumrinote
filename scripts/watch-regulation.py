"""규제지역·대출 규제 발표 감시 (매일 자동 갱신 작업에서 실행).

국토교통부·금융위원회 보도자료 목록을 읽어, 규제지역(투기과열지구·조정대상지역) 지정·해제나
LTV·DSR·스트레스 금리 같은 대출 규제 발표로 보이는 새 글이 있으면 알림 파일을 만든다.
워크플로가 이 파일로 GitHub 이슈를 열어 운영자에게 메일로 알린다.

규제 수치·지역 목록(src/lib/check.ts 의 GG_REG, src/data/regulation.json)은 사람이 보도자료 원문을
확인한 뒤 고친다. 잘못 읽으면 고객에게 틀린 한도를 보여 주게 되므로 자동으로 바꾸지 않는다.

사용: python scripts/watch-regulation.py [알림파일경로]
  - 상태 파일: src/data/regulation-watch.json (이미 본 글 목록)
  - 첫 실행은 지금 목록을 '이미 본 글'로 기록만 하고 알리지 않는다.
  - 한 사이트라도 목록을 읽지 못하면 exit 1 (워크플로가 실패로 알림)
"""
import html
import http.cookiejar
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "src" / "data" / "regulation-watch.json"
KST = timezone(timedelta(hours=9))
UA = "Mozilla/5.0 (compatible; geumrinote-data-update)"

# 규제지역·주택대출 규제와 관련된 제목만 고른다
KEYWORDS = re.compile(
    r"투기과열|조정대상|규제지역|토지거래허가|LTV|DSR|스트레스|가계부채|주택담보대출|주담대|"
    r"주택시장\s*안정|부동산\s*대책|주택공급|대출\s*규제|전세대출|정책대출|디딤돌|보금자리"
)

SOURCES = [
    {
        "name": "국토교통부 보도자료",
        "pages": [f"https://www.molit.go.kr/USR/NEWS/m_71/lst.jsp?lcmspage={p}" for p in (1, 2, 3)],
        "item": re.compile(r'href="dtl\.jsp\?lcmspage=\d+&amp;id=(\d+)"[^>]*>\s*([^<]+?)\s*<', re.S),
        "url": "https://www.molit.go.kr/USR/NEWS/m_71/dtl.jsp?id={id}",
        "key": "molit",
    },
    {
        "name": "금융위원회 보도자료",
        "pages": [f"https://www.fsc.go.kr/no010101?curPage={p}" for p in (1, 2, 3)],
        "item": re.compile(r'href="/no010101/(\d+)\?[^"]*"\s+title="([^"]+)"'),
        "url": "https://www.fsc.go.kr/no010101/{id}",
        "key": "fsc",
    },
]


def fetch(url: str) -> str:
    jar = http.cookiejar.CookieJar()  # 국토부는 쿠키를 받은 뒤 다시 요청해야 본문을 준다
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    opener.addheaders = [("User-Agent", UA)]
    with opener.open(url, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def main() -> int:
    out_path = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    first_run = not STATE.exists()
    state = {"checkedAt": "", "seen": {}} if first_run else json.loads(STATE.read_text(encoding="utf-8"))
    seen: dict = state.setdefault("seen", {})

    found, read_ok, errors = [], 0, []
    for src in SOURCES:
        items = {}
        for page in src["pages"]:
            try:
                text = fetch(page)
            except Exception as e:  # noqa: BLE001 - 사이트 장애는 알림으로 넘긴다
                errors.append(f"{src['name']}: {e}")
                continue
            for m in src["item"].finditer(text):
                items[m.group(1)] = html.unescape(re.sub(r"\s+", " ", m.group(2))).strip()
        if not items:
            errors.append(f"{src['name']}: 목록을 읽지 못했습니다(사이트 구조가 바뀌었을 수 있음)")
            continue
        read_ok += 1
        known = set(seen.get(src["key"], []))
        for id_, title in items.items():
            if id_ in known or not KEYWORDS.search(title):
                continue
            found.append({"source": src["name"], "title": title, "url": src["url"].format(id=id_)})
            known.add(id_)
        # 최근 400건만 기억한다(목록 두 쪽보다 넉넉히)
        seen[src["key"]] = sorted(known, key=lambda x: int(x))[-400:]

    for e in errors:
        print("경고:", e)
    if read_ok == 0:
        print("두 사이트 모두 목록을 읽지 못했습니다")
        return 1

    state["checkedAt"] = datetime.now(KST).strftime("%Y-%m-%d")
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if first_run:
        print(f"첫 실행: 관련 글 {len(found)}건을 이미 본 글로 기록만 했습니다")
        for f in found:
            print(" -", f["source"], f["title"])
        return 0

    print(f"새 관련 발표 {len(found)}건")
    if found and out_path:
        lines = [f"- [{f['source']}] [{f['title']}]({f['url']})" for f in found]
        out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    for f in found:
        print(" -", f["source"], f["title"], f["url"])
    # 한쪽 사이트만 못 읽어도 실패로 알려 감시가 조용히 멈추지 않게 한다
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
