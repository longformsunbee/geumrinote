# 금리노트 운영 절차 (Phase 10)

사이트의 모든 숫자는 사람이 공식 사이트에서 확인해 JSON에 넣은 값이다. 이 문서는 "언제, 어디를 열고, 어느 칸을 고치고, 무엇을 확인하나"를 적는다.
값을 지어내지 않는다: 확인 못 한 값은 `null`로 두면 화면에 "확인 중"으로 나온다.

## 0. 작업 시작 전 (노트북·집 PC 공통)

```powershell
cd C:\work\geumrinote
git switch v2
git pull
npm ci        # 처음이거나 package-lock.json이 바뀌었을 때만
```

두 PC에서 번갈아 작업하므로 **시작할 때 pull, 끝나면 push**. 개발 서버: 앱의 미리보기 "geumrinote-v2"(http://localhost:4321/geumrinote/).

## 1. 갱신 일정표

| 데이터 | 주기 | 시점 | 공식 출처 | 고칠 파일 |
|---|---|---|---|---|
| 은행별 주담대·전세·신용 금리 | 월 1회 | 매월 말 (다음: 2026-12-29) | 은행연합회 소비자포털 portal.kfb.or.kr → 금리비교 → 가계대출금리 | `src/data/bank-rates.json` |
| 코픽스 신규·잔액·신잔액 | 월 1회 | 매월 15일 전후 (다음: 2026-12-15) | portal.kfb.or.kr/compare/cofix.php | `src/data/indicators.json` |
| 단기 코픽스 | 주 1회 | 매주 수요일 전후 | 같은 페이지 | `src/data/indicators.json` (월 갱신 때 함께 해도 됨) |
| 기준금리 | 결정 시 | 금융통화위원회 일정 | 한국은행 www.bok.or.kr | `src/data/indicators.json` |
| 정책대출 금리·요건 | 바뀔 때 | 기관 공지 | 한국주택금융공사 www.hf.go.kr, 주택도시기금 nhuf.molit.go.kr | `src/data/policy-loans.json` |
| LTV·DSR·스트레스 금리 | 발표 시 | 금융위원회 보도자료 | 금융위원회 www.fsc.go.kr | `src/data/regulation.json` |

**알고 있는 다음 일정**
- 2026-12-15 코픽스(11월분) 공시
- 2026-12-29 은행연합회 가계대출금리 공시
- 2026-12-31 지방 주담대 스트레스 금리 0.75% 유효기간 끝 → 2027년 상반기 방침 발표되면 `regulation.json` 갱신

## 2. 자동 경고 (갱신을 잊었을 때)

`npm run build`나 개발 서버를 켜면 맨 앞에 점검 결과가 나온다.
- `데이터 기준일 점검: 갱신할 항목 없음` → 정상
- `갱신 필요: …` → 해당 항목을 아래 절차대로 갱신

경고 조건(`src/lib/freshness.ts`):
- `meta.json`의 다음 공시 예정일, `bank-rates.json`의 `nextDisclosure`가 오늘보다 앞
- `regulation.json` 스트레스 금리의 `validUntil`이 지남 (계산기는 지난 값을 쓰지 않고 "확인 필요"로 둔다)
- 확인일이 오래됨: 지표 45일, 정책대출 90일, 규제 120일

경고만 하고 빌드는 멈추지 않는다. 대신 두 파일의 은행연합회 다음 공시일이 서로 다르면 테스트가 실패해 빌드가 멈춘다(화면마다 날짜가 달라지는 것 방지).

## 3. 데이터별 갱신 방법

공통: 값을 고친 뒤 **기준일·다음 공시일도 같이** 바꾼다. 화면의 날짜는 모두 이 칸에서 자동으로 나온다(페이지 파일에 날짜를 직접 쓰지 않는다).

### 3-1. 은행별 금리 — `bank-rates.json`
1. 내장 브라우저(Aside)로 은행연합회 소비자포털 가계대출금리 비교 화면을 연다. 대출 종류는 라디오 버튼 `opt_1`(주택담보 분할상환 / 전세자금 / 일반신용)을 골라야 바뀐다.
2. 상품 3개 × 은행별로 신용점수 구간 금리를 옮긴다: `products[].banks[].rates`의 `avg`, `951-1000` … 구간 칸. 공시가 없는 칸은 `null`. 평균 신용점수는 `avgCreditScore`.
3. 맨 위 칸: `disclosedAt`(공시 월, 예 `2026-12`), `basis`(대상 월, 예 `2026-11 신규취급액`), `nextDisclosure`(다음 공시일).
4. `meta.json`: `checkedAt`(오늘), `nextDisclosures`의 `kfb` 날짜 = 위 `nextDisclosure`와 같게.

### 3-2. 코픽스·기준금리 — `indicators.json`
1. 코픽스 페이지에서 신규취급액·잔액·신잔액·단기 값을 확인.
2. `items[]`의 `cofix_new`, `cofix_balance`, `cofix_new_balance`, `cofix_short`: `value`(새 값), `change`(전월 대비, 내리면 음수), `announcedAt`(공시일), `label`(예 `12.15 공시`).
3. 월 공시면 `cofixTrend` 끝에 대상 월 한 줄 추가: `{ "month": "2026-11", "new": …, "balance": … }`. 12개월 넘으면 맨 앞 줄을 빼도 된다(차트는 있는 만큼 그림).
4. 기준금리가 바뀌면 `base`의 `value`·`change`·`announcedAt`·`label`.
5. `checkedAt` = 오늘. `meta.json`의 `cofix` 다음 공시일을 다음 달 15일 전후로.

### 3-3. 정책대출 — `policy-loans.json`
1. 기관 상품 페이지(각 항목의 `url`)를 연다. 기금 상품 경로: 디딤돌 FP05030101, 신생아 구입 FP05030801, 신생아 전세 FP05021401, 버팀목 FP05020101.
2. 바뀐 칸만 고친다: `rates`(금리 범위 문구와 `min`·`max`), `limit`, `term`, `income`, `house`, `preferential`, `prepayFee`.
3. **요건이 바뀌면 `eligibility`도 같이** 고친다. "내가 해당되나?" 간이 판정이 이 칸을 쓴다(소득 `income`, 주택가격 `price`, 전세보증금 `deposit`, 무주택 `noHome`, 출산 `birth`). 확인 못 한 요건은 `null` → 화면에 "확인 필요".
4. `checkedAt` = 오늘.
5. `npm test`로 판정 테스트(`tests/check.test.ts`)가 통과하는지 확인. 요건 숫자를 바꿨으면 테스트 기대값도 바꿔야 할 수 있다.

### 3-4. 대출 규제 — `regulation.json`
1. 금융위원회 보도자료를 읽고 바뀐 수치만 고친다: `ltv`, `priceCaps`, `dsrCap`, `stress`, `maxTermYearsStrict`.
2. `sources`에 보도자료 제목과 발표일을 한 줄 추가.
3. 기간이 정해진 값은 `validUntil`에 끝나는 날(없으면 `null`).
4. `checkedAt` = 오늘. 한도 계산기(`/tools/limit/`)와 조건 입력 결과에서 예시 몇 개를 계산해 보도자료 예시와 맞는지 본다.

## 4. 갱신 후 확인 → 커밋

```powershell
npm run build                 # 테스트 → 타입 검사 → 빌드. 오류 0, "갱신할 항목 없음" 확인
```

화면 확인(개발 서버):
- 홈 상단 "공시 금리 기준 · ○월 ○일 확인"
- `/rates/` 출처 줄(공시 월·기준·다음 공시일), 은행 순서
- `/rates/indicators/` 지표 카드·추이 차트
- `/loans/policy/` 정책대출 카드 기준일, 간이 판정
- `/tools/limit/` 규제 기준일

```powershell
git add -A
git commit -m "데이터: 2026-12 은행연합회 공시 반영"
git push
```

push는 v2 브랜치. 공개 사이트(main) 반영은 운영자가 정한 뒤에만.

## 5. 상담신청 처리

- 접수 위치: 구글 시트 "금리노트 상담신청 접수" → 탭 "설문지 응답 시트1". A~F는 폼이 채움, **G 처리상태 · H 담당자 · I 메모**는 직원이 기입.
- 고른 연락 시간(E열)에 연락. 사이트 안내 문구는 "뱅크아파트공인중개사사무소 상담 직원이 연락드립니다", 010-4338-1447은 **문자 전용 번호**(전화 통화용 아님, 2026-12-05 사용자 지정) — 사이트 링크는 sms:.
- 상담신청서 "궁금한 금리 종류" 값은 "주택담보대출금리"처럼 "금리"가 붙어 시트에 들어온다(2026-12-05부터).
- 상담 범위는 공시 금리 비교와 계산 결과 안내까지. 대출 상담·대출 신청 대행·금융회사 연결은 하지 않는다(대출모집인 등록 없이 운영).
- 응답 시트 공유는 운영자·상담 담당자로 한정(개인정보처리방침 8번과 일치해야 함).
- **파기**: 상담이 끝난 날로부터 6개월이 지난 행은 지운다(개인정보처리방침 3번). 매월 1일에 처리상태가 "종결"이고 종결 6개월이 지난 행을 확인해 삭제.
- 테스트 행(2026-12-03, 2026-12-04 "[테스트]")은 운영자가 정리.
- 개인정보는 금융회사를 포함한 제3자에게 넘기지 않는다(방침 5번).

## 6. 글 추가 (가이드·Q&A)

1. `src/content/guide/{주소}.md` 또는 `src/content/qna/{주소}.md` 만들기. 파일 이름이 주소가 된다(영문 소문자·하이픈).
2. 샘플 `src/content/guide/balance-loan-schedule.md`를 복사해 채운다: `title`("궁금증｜해결 방법" 형식), `category`, `publishedAt`, `summary`(2문단), `sections`(제목·문단·2열 표), `faq`(3개), `tool`, `sources`(출처·날짜).
3. 숫자에는 출처, 규제 수치에는 기준일. 경험담을 지어내지 않는다. 금지 표현은 빌드가 막는다(`tests/copy.test.ts`).
4. 다 채우면 `draft: false` → 검색·사이트맵에 들어간다. 고친 날은 `updatedAt`.

상품 페이지 문안은 `src/content/loans/*.md` frontmatter에 채운다(비어 있으면 화면에 [작성 필요]).

## 7. 공개(main 반영) 후 할 일

- 네이버 서치어드바이저, Google Search Console에 `https://longformsunbee.github.io/geumrinote/sitemap.xml` 등록
- 공유 이미지를 바꿀 때: `node scripts/make-og.mjs` (Windows 맑은 고딕 사용)

## 8. 관련 문서
- `docs/GUIDE.md` 전체 지침(12-3 갱신표, 13 상담 연동, 14 고지)
- `docs/QA.md` 점검 결과와 미확정 항목 목록
