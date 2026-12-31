import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // The stage's car, which the tests read in as it is (`src/game/carModel.fixture.ts`).
  assetsInclude: ['**/*.glb'],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
