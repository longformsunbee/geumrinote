// 공유 이미지(OG) 1200×630 만들기: node scripts/make-og.mjs → public/og.png
// 글자는 Windows의 맑은 고딕으로 그린다(다른 OS면 FONT를 바꿀 것). 아이콘은 public/images/icons의 우리 아이콘. 로고 마크는 먼저 node scripts/make-icons.mjs.
import sharp from 'sharp';

const FONT = "'Malgun Gothic', 'Noto Sans KR', sans-serif";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#ffffff"/>
  <circle cx="1010" cy="300" r="250" fill="#eef9f4"/>
  <circle cx="1130" cy="80" r="70" fill="#fff1dc"/>
  <rect x="0" y="0" width="1200" height="14" fill="#0fa678"/>
  <g transform="translate(80 92)">
    <text x="84" y="46" font-family="${FONT}" font-size="40" font-weight="700" fill="#21303a">금리<tspan fill="#0E9470">공감</tspan></text>
  </g>
  <text x="80" y="290" font-family="${FONT}" font-size="66" font-weight="700" fill="#191f28">공시 대출금리,</text>
  <text x="80" y="376" font-family="${FONT}" font-size="66" font-weight="700" fill="#191f28">한눈에 <tspan fill="#087f5b">비교하고 계산</tspan>까지</text>
  <text x="80" y="456" font-family="${FONT}" font-size="30" fill="#4e5968">은행별 금리 · 월 상환액 · 대출 한도 · 잔금 일정</text>
  <rect x="80" y="510" width="384" height="56" rx="28" fill="#eef9f4"/>
  <text x="104" y="547" font-family="${FONT}" font-size="24" font-weight="700" fill="#087f5b">은행연합회·한국은행 공시 기준</text>
</svg>`;

const icon = (name, size) => sharp(`public/images/icons/${name}.png`).resize(size, size).toBuffer();
await sharp(Buffer.from(svg))
  .composite([
    { input: await sharp('public/images/logo-mark.png').resize(64, 64).toBuffer(), left: 80, top: 92 }, // 로고 마크(scripts/make-icons.mjs)
    { input: await icon('mortgage', 230), left: 830, top: 150 },
    { input: await icon('calculator', 170), left: 990, top: 330 },
  ])
  .png({ compressionLevel: 9 })
  .toFile('public/og.png');
console.log('public/og.png 완료');
