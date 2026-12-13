// 페이지별 공유 대표 그림 (2026-12-12). 블로그 본문 배너와 같은 그림을 쓴다.
// 원본·생성 스크립트: 클로드코드모음/뱅크아파트블로그/금리공감_배너/make_banners.py (2026-12-13 이름 변경으로 새로 생성, 예전 금리노트_배너 폴더는 보존) (1200×630).
// 표에 없는 페이지는 기본 og.png.
export const OG_BY_PATH: Record<string, { file: string; alt: string }> = {
  '/tools/limit/': { file: 'og/limit.png', alt: '금리공감 대출 한도 계산기 — 스트레스 DSR까지 반영한 내 대출 한도' },
  '/tools/payment/': { file: 'og/payment.png', alt: '금리공감 월 상환액 계산기 — 상환 방식별로 비교하는 내 월 상환액' },
  '/tools/timeline/': { file: 'og/timeline.png', alt: '금리공감 잔금 일정 계산기 — 잔금일까지 며칠 남았나요? 준비 순서 한눈에' },
  '/loans/balance/': { file: 'og/balance.png', alt: '금리공감 잔금대출 금리비교 — 입주·매매 잔금대출 은행별 금리 비교' },
  '/tools/refinance/': { file: 'og/refinance.png', alt: '금리공감 갈아타기 손익 계산기 — 지금 갈아타면 얼마나 아낄까?' },
  '/tools/prepayment/': { file: 'og/prepayment.png', alt: '금리공감 중도상환수수료 계산기 — 일찍 갚을 때 드는 비용 중도상환수수료' },
  '/loans/mortgage/': { file: 'og/mortgage.png', alt: '금리공감 주택담보대출 금리비교 — 은행별 주택담보대출 공시 금리 한눈에' },
  '/loans/jeonse/': { file: 'og/jeonse.png', alt: '금리공감 전세자금대출 금리비교 — 전세자금대출 은행별 금리 비교' },
  '/loans/policy/': { file: 'og/policy.png', alt: '금리공감 정책대출 금리비교 — 보금자리론·디딤돌 정책대출 금리 비교' },
  '/rates/indicators/': { file: 'og/indicators.png', alt: '금리공감 오늘의 기준 지표 — 기준금리·코픽스·금융채 오늘의 기준 지표' },
  '/apply/': { file: 'og/apply.png', alt: '금리공감 청약·중도금 금리 정보 — 청약에 당첨됐다면 중도금 금리부터' },
  '/redev/': { file: 'og/redev.png', alt: '금리공감 재건축·재개발 대출 금리 — 재건축·재개발 우리 구역 대출 금리' },
  '/tools/land/': { file: 'og/land.png', alt: '금리공감 내 땅 담보가치 조회 — 내 땅, 담보로 하면 얼마나 될까?' },
  '/loans/business-apt/': { file: 'og/business.png', alt: '금리공감 사장님 아파트담보대출 금리비교 — 사장님 사업자금 아파트 담보로 비교' },
  '/tools/biz-refinance/': { file: 'og/bizrefi.png', alt: '금리공감 사장님 대출 갈아타기 손익 계산기 — 사장님 대출 갈아타면 남을까?' },
  '/check/': { file: 'og/check.png', alt: '금리공감 내 조건으로 대출 찾기 — 내 조건에 맞는 대출 찾기' },
};
