// 계산기 목록 (허브 · "다른 계산기" 링크에서 같이 쓴다)
export const TOOLS = [
  { slug: 'payment', title: '월 상환액 계산기', short: '월 상환액', icon: 'calculator', desc: '원리금균등·원금균등·만기일시와 거치기간까지, 매달 내는 돈과 총이자를 비교합니다.' },
  { slug: 'limit', title: '대출 한도 계산기', short: '대출 한도', icon: 'mortgage', desc: '지역·주택 보유·소득으로 LTV와 스트레스 DSR을 적용해 한도를 어림합니다.' },
  { slug: 'apt-limit', title: '아파트 단지별 최대 한도', short: '아파트 한도', icon: 'mortgage', desc: '아파트 단지와 타입만 고르면 잔금·갈아타기·생활자금·사업자금·세입자 보증금 반환 최대 한도를 규제지역·LTV·DSR 기준으로 계산합니다.' },
  { slug: 'refinance', title: '갈아타기 손익 계산기', short: '갈아타기 손익', icon: 'refinance', desc: '금리 차이로 아끼는 이자와 중도상환수수료·비용을 비교해 순이익과 본전 시점을 봅니다.' },
  { slug: 'biz-refinance', title: '사장님 대출 갈아타기 손익 계산기', short: '사장님 갈아타기', icon: 'refinance', desc: '사업자대출을 옮기거나 여러 건을 묶을 때 수수료·보증료까지 넣어 순이익과 본전 시점을 봅니다.' },
  { slug: 'prepayment', title: '중도상환수수료 계산기', short: '중도상환수수료', icon: 'credit', desc: '면제 조건별 수수료와, 몇 달 쓰고 갚을 때 드는 총비용을 계산합니다.' },
  { slug: 'land', title: '내 땅 담보가치 조회', short: '토지 담보가치', icon: 'mortgage', desc: '지번 주소로 공시지가·지목·면적을 불러와 농협, 신협·새마을금고 기준 토지 담보 예상 한도와 이자를 계산합니다.' },
  { slug: 'timeline', title: '잔금 일정 계산기', short: '잔금 일정', icon: 'guide', desc: '잔금일에서 거꾸로 계산한 준비 단계 날짜를 보고 캘린더(.ics)로 저장합니다.' },
] as const;
