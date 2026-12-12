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

// GitHub Pages + 자체 도메인: https://rate.bankapt.co.kr/ (public/CNAME, DNS는 카페24에서 rate CNAME → longformsunbee.github.io)
export default defineConfig({
  site: 'https://rate.bankapt.co.kr',
  base: '/',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [freshness(), devOnlyPages()],
});
