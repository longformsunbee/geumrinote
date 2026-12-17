// 상황별 카테고리 5개 (2026-12-09 사용자 결정: 아파트·청약·재건축·재개발·전세·갈아타기).
// 메뉴·첫 화면 상황 카드·카테고리 첫 페이지가 모두 이 목록을 쓴다.
import type { KeyNumberId } from './key-numbers';
import type { GuideCategory } from './seo';

export type CategoryId = 'apt' | 'apply' | 'redev' | 'jeonse' | 'refi';
export interface CatLink { label: string; href: string; desc: string }
export interface Category {
  id: CategoryId;
  /** 사이트 안 경로 */
  href: string;
  /** 메뉴 이름 */
  label: string;
  /** 첫 화면 상황 카드 문구 */
  situation: string;
  icon: string;
  title: string;
  lead: string;
  keyNumbers: KeyNumberId[];
  rates: CatLink[];
  tools: CatLink[];
  guides: GuideCategory[];
  /** 머리말 바로 아래 '내 조건으로 대출 찾기' 배너 (check/ 로 이동, p 로 목적 미리 선택) */
  finder?: { href: string; desc: string; /** 제목 뒤 작은 글씨 */ sub?: string };
}

export const CATEGORIES: Category[] = [
  {
    id: 'apt', href: 'apt/', label: '아파트', situation: '아파트 사요', icon: 'mortgage.png',
    title: '아파트 살 때 필요한 대출, 한곳에서 정리하세요',
    lead: '주택담보대출 금리 비교부터 잔금대출 일정, 정책대출, 한도와 월 상환액 계산까지 매매에 필요한 것만 모았습니다.',
    keyNumbers: ['mortgage', 'cofix'],
    rates: [
      { label: '주택담보대출 금리', href: 'rates/', desc: '은행연합회 공시 은행별 금리' },
      { label: '잔금대출', href: 'loans/balance/', desc: '잔금일 기준 준비 순서와 금리 비교' },
      { label: '정책대출', href: 'loans/policy/', desc: '디딤돌·보금자리론 등 조건 확인' },
      { label: '주택담보대출 안내', href: 'loans/mortgage/', desc: '상품 구조와 고르는 기준' },
      { label: '사장님 아파트담보대출', href: 'check/?p=biz', desc: '사업자금 예상 한도·이자 바로 조회' },
    ],
    tools: [
      { label: '아파트 단지별 최대 한도', href: 'tools/apt-limit/', desc: '단지·타입만 고르면 계산' },
      { label: '대출 한도 계산', href: 'tools/limit/', desc: 'LTV·스트레스 DSR 기준' },
      { label: '월 상환액 계산', href: 'tools/payment/', desc: '상환 방식별 비교' },
      { label: '잔금 일정 계산', href: 'tools/timeline/', desc: '잔금 D-day 준비 단계' },
    ],
    guides: ['주택담보대출', '잔금대출', '정책대출'],
    // 2026-12-17 대표님: 카드는 그대로, 제목에 목적을 괄호로 덧붙인다. 아파트는 대출찾기 안에서 단지만 고르면 시세가 자동 반영된다.
    finder: { href: 'check/', sub: '(아파트 구입, 대환, 전세보증금 반환, 사업자금대출, 생활자금 등)', desc: '집값·소득 몇 가지만 답하면 예상 한도, 월 상환액, 정책대출 해당 여부를 바로 보여 드려요.' },
  },
  {
    id: 'apply', href: 'apply/', label: '청약', situation: '청약 당첨됐어요', icon: 'calculator.png',
    title: '청약 당첨 뒤, 중도금대출 금리부터 확인하세요',
    lead: '중도금 금리 낮은 순, 단지별 중도금 일정과 이자 조건, 잔금대출 준비 시기까지 청약 당첨자에게 필요한 것을 모았습니다.',
    keyNumbers: [], rates: [], tools: [], guides: ['잔금대출'],
  },
  {
    id: 'redev', href: 'redev/', label: '재건축·재개발', situation: '재건축·재개발 구역이에요', icon: 'guide.png',
    title: '우리 구역 이주비·사업비·중도금 금리, 비교해 보세요',
    lead: '조합원은 이주비·사업비대출, 일반분양자는 중도금대출 금리가 궁금합니다. 전국 정비사업 구역을 찾아 금리 비교 자료를 신청하세요.',
    keyNumbers: [], rates: [], tools: [], guides: [],
  },
  {
    id: 'jeonse', href: 'jeonse/', label: '전세', situation: '전세 구해요', icon: 'jeonse.png',
    title: '전세 구할 때, 전세대출 금리와 이자부터 보세요',
    lead: '은행별 전세자금대출 공시 금리와 버팀목 같은 정책 전세대출, 매달 내는 이자 계산을 한곳에 모았습니다.',
    keyNumbers: ['jeonse'],
    rates: [
      { label: '전세대출 금리', href: 'rates/?p=jeonse', desc: '은행연합회 공시 은행별 금리' },
      { label: '전세자금대출 안내', href: 'loans/jeonse/', desc: '보증기관·한도·신청 순서' },
      { label: '정책 전세대출', href: 'loans/policy/', desc: '버팀목 등 조건 확인' },
    ],
    tools: [
      { label: '월 이자 계산', href: 'tools/payment/', desc: '만기일시 상환으로 매달 이자 확인' },
    ],
    guides: ['전세대출'],
    finder: { href: 'check/?p=jeonse', desc: '보증금·소득 몇 가지만 답하면 예상 한도, 매달 이자, 버팀목 등 정책대출 해당 여부를 바로 보여 드려요.' },
  },
  {
    id: 'refi', href: 'refi/', label: '갈아타기', situation: '대출 갈아타요', icon: 'refinance.png',
    title: '지금 대출, 갈아타면 이득인지 계산해 보세요',
    lead: '지금 금리와 공시 금리를 비교하고, 중도상환수수료까지 넣어 갈아탔을 때 실제로 남는 금액을 계산합니다.',
    keyNumbers: ['mortgage', 'cofix'],
    rates: [
      { label: '주택담보대출 금리', href: 'rates/', desc: '지금 내 금리와 비교' },
      { label: '전세대출 금리', href: 'rates/?p=jeonse', desc: '전세대출 갈아타기 비교' },
      { label: '갈아타기 안내', href: 'loans/refinance/', desc: '순서와 따져 볼 점' },
    ],
    tools: [
      { label: '갈아타기 손익 계산', href: 'tools/refinance/', desc: '순이익·손익분기 개월' },
      { label: '사장님 대출 갈아타기 계산', href: 'tools/biz-refinance/', desc: '사업자대출 묶기·보증료까지' },
      { label: '중도상환수수료 계산', href: 'tools/prepayment/', desc: '수수료 포함 총비용' },
      { label: '월 상환액 계산', href: 'tools/payment/', desc: '바꾼 뒤 매달 내는 돈' },
    ],
    guides: ['갈아타기'],
    finder: { href: 'check/?p=refi', desc: '지금 금리·잔액 몇 가지만 답하면 공시 금리 기준으로 갈아탔을 때 월 상환액과 남는 금액을 바로 보여 드려요.' },
  },
];

export const categoryOf = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!;
