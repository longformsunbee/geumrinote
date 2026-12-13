// 홈 첫 방문 소개 '왜 금리공감인가?'(src/components/home/WhyIntro.astro)에 쓰는 값.
// 공감 기능 목록: 실제로 열린 기능만 ready=true. 준비 중인 기능은 화면에 '준비 중'으로 보인다.
// 순서·이름은 공감 아이디어 로드맵(1 같은 고민 → 2 체감 투표 → 4 익명 금리 공유 → 3 알림)과 금리 꿀팁.

export interface IntroFeature { id: string; name: string; desc: string; ready: boolean }

export const INTRO_FEATURES: IntroFeature[] = [
  { id: 'tips', name: '금리 꿀팁', desc: '실제로 금리를 받은 사람들의 경험을 검수해서 올려요.', ready: true },
  { id: 'same-worry', name: '나도 같은 고민이에요', desc: '같은 고민이 많이 모인 질문은 다음 Q&A로 답해 드려요.', ready: true },
  { id: 'poll', name: '이번 주 체감 투표', desc: '내가 느낀 금리와 실제 금리를 나란히 봐요.', ready: false },
  { id: 'wait-alert', name: '같이 기다려요', desc: '금리가 내려가면 알려 드려요.', ready: false },
  { id: 'rate-share', name: '나도 이 금리 받았어요', desc: '사람들이 실제로 받은 금리 범위를 보여 드려요.', ready: false },
];

/** 소개 화면을 켤지. 2026-12-13 대표님 결정: 공감 기능(체감 투표·익명 금리 공유·알림)을 다 만든 뒤에 켠다.
 *  켤 때는 true 로 바꾸고 INTRO_FEATURES 의 ready 를 맞춘다. 끄면 홈과 개인정보처리방침에서 모두 빠진다. */
export const INTRO_ON = false;

/** 소개 화면 단계 수(왜 → 많죠 → 그래서 → 이렇게 공감 → 시작) */
export const INTRO_STEPS = 5;
