// @ts-check
// @ts-ignore 이 저장소에는 @types/node가 없다(설정 파일은 빌드 중 Node에서만 실행)
import { rm } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import { freshnessWarnings, localToday } from './src/lib/freshness.ts';
import meta from './src/data/meta.json';
import bankRates from './src/data/bank-rates.json';
import indicators from './src/data/indicators.json';
import policy from './src/data/policy-loans.json';
import regulation from './src/data/regulation.json';

/** 데이터 갱신 누락 경고 (docs/OPERATIONS.md): 공시 예정일·유효기간이 지난 값이 있으면 알린다. 빌드는 계속한다. */
const freshness = () => {
  /** @param {import('astro').AstroIntegrationLogger} logger */
  const report = (logger) => {
    const w = freshnessWarnings(/** @type {any} */ ({ meta, bankRates, indicators, policy, regulation }), localToday());
    if (w.length === 0) logger.info('데이터 기준일 점검: 갱신할 항목 없음');
    else w.forEach((m) => logger.warn(`갱신 필요: ${m}`));
  };
  return {
    name: 'geumrinote-freshness',
    hooks: {
      'astro:build:start': (/** @type {any} */ { logger }) => report(logger),
      'astro:server:start': (/** @type {any} */ { logger }) => report(logger),
    },
  };
};

/** 개발용 디자인 견본(/styleguide/)은 npm run dev에서만 본다. 운영 빌드 결과물(dist)에서는 빼서 공개 주소로 열리지 않게 한다.
 *  원본 src/pages/styleguide.astro는 그대로 둔다. */
const devOnlyPages = () => ({
  name: 'geumrinote-dev-only-pages',
  hooks: {
    'astro:build:done': async (/** @type {any} */ { dir, logger }) => {
      await rm(new URL('styleguide/', dir), { recursive: true, force: true });
      logger.info('개발용 페이지 제외: /styleguide/');
    },
  },
});

// GitHub Pages + 자체 도메인: https://www.geumrigonggam.co.kr/ (2026-12-14부터. public/CNAME, DNS는 후이즈에서 www CNAME → longformsunbee.github.io,
// 도메인 자체는 GitHub Pages A 레코드 4개). 옛 주소 rate.bankapt.co.kr 은 별도 저장소(rate-bankapt-redirect)가 같은 화면의 새 주소로 넘겨 준다.
export default defineConfig({
  site: 'https://www.geumrigonggam.co.kr',
  base: '/',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [freshness(), devOnlyPages()],
});
