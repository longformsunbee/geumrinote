// 한도 계산 1,800개 조합 테스트가 느린 PC에서도 시간 초과로 실패하지 않게 여유를 둔다.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
