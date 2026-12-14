// 앱 아이콘 만들기 (2026-12-14 로고 시안 1: 초록 말풍선 두 개 + %): node scripts/make-icons.mjs
// - public/apple-touch-icon.png 180×180: 아이폰 홈 화면. 모서리는 아이폰이 직접 둥글게 깎으므로 꽉 찬 사각형으로 만든다.
// - public/icon-192.png, icon-512.png: 안드로이드 홈 화면·알림 아이콘(manifest). 둥근 사각형.
// - public/icon-maskable-512.png: 안드로이드가 원·물방울 모양으로 잘라도 그림이 남도록 여백을 둔 것.
// - public/badge-72.png: 안드로이드 상단 알림줄 작은 아이콘. 흰색 모양만 쓰고 바탕은 투명해야 한다.
// - public/images/logo-mark.png 256×256: 공유 이미지(og) 만들 때 쓰는 로고 마크.
import sharp from 'sharp';

const GREEN = '#0E9470';
// 말풍선 두 개 + % (viewBox 0 0 48 44 안의 그림, favicon.svg 와 같은 모양)
const mark = (front, back, pct) => `
  <path d="M26 12h10a10 10 0 0 1 10 10v6a10 10 0 0 1-4.6 8.4l.4 6.4-7.8-4.8H26a10 10 0 0 1-10-10v-6a10 10 0 0 1 10-10z" fill="${back}"/>
  <path d="M12 2h12a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10H13.6l-7.8 4.8.4-6.4A10 10 0 0 1 2 20v-8A10 10 0 0 1 12 2z" fill="${front}"/>
  <circle cx="12.4" cy="10.6" r="3.2" fill="none" stroke="${pct}" stroke-width="2.6"/>
  <circle cx="23.6" cy="21.4" r="3.2" fill="none" stroke="${pct}" stroke-width="2.6"/>
  <path d="M25.2 7.6 10.8 24.4" stroke="${pct}" stroke-width="2.8" stroke-linecap="round"/>`;

// 사각형 바탕 위에 마크. scale 은 64칸 기준 마크 크기(1 = favicon 과 같은 비율)
const tile = ({ rx = 16, scale = 1 } = {}) => {
  const w = 48 * scale, h = 44 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${rx}" fill="${GREEN}"/>
  <g transform="translate(${(64 - w) / 2 + 1 * scale} ${(64 - h) / 2 + 1 * scale}) scale(${scale})">${mark('#fff', '#6EDCC0', GREEN)}</g>
</svg>`;
};

const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 72 * size / 64 * 4 }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);

await png(tile({ rx: 0 }), 180, 'public/apple-touch-icon.png');
await png(tile(), 192, 'public/icon-192.png');
await png(tile(), 512, 'public/icon-512.png');
await png(tile({ rx: 0, scale: 0.78 }), 512, 'public/icon-maskable-512.png');
await png(tile(), 256, 'public/images/logo-mark.png');

// 알림줄 배지: 앞 말풍선 모양만 흰색, % 는 투명하게 뚫는다.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -8 60 60">
  <defs><mask id="m"><rect x="-6" y="-8" width="60" height="60" fill="#fff"/>
    <circle cx="12.4" cy="10.6" r="3.2" fill="none" stroke="#000" stroke-width="2.6"/>
    <circle cx="23.6" cy="21.4" r="3.2" fill="none" stroke="#000" stroke-width="2.6"/>
    <path d="M25.2 7.6 10.8 24.4" stroke="#000" stroke-width="2.8" stroke-linecap="round"/></mask></defs>
  <g mask="url(#m)" fill="#fff">
    <path d="M26 12h10a10 10 0 0 1 10 10v6a10 10 0 0 1-4.6 8.4l.4 6.4-7.8-4.8H26a10 10 0 0 1-10-10v-6a10 10 0 0 1 10-10z" opacity=".55"/>
    <path d="M12 2h12a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10H13.6l-7.8 4.8.4-6.4A10 10 0 0 1 2 20v-8A10 10 0 0 1 12 2z"/>
  </g>
</svg>`;
await sharp(Buffer.from(badge), { density: 300 }).resize(72, 72).png({ compressionLevel: 9 }).toFile('public/badge-72.png');
console.log('아이콘 6개 완료');
