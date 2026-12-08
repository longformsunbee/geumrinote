// @ts-check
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

// GitHub Pages + 자체 도메인: https://rate.bankapt.co.kr/ (public/CNAME, DNS는 카페24에서 rate CNAME → longformsunbee.github.io)
export default defineConfig({
  site: 'https://rate.bankapt.co.kr',
  base: '/',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  integrations: [freshness()],
});
