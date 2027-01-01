import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // The stage's car, which the tests read in as it is (`src/game/carModel.fixture.ts`).
  assetsInclude: ['**/*.glb'],
  // Two pages: the site, and the credits and licences (`credits.html`, built by `src/credits/`).
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { input: { main: 'index.html', credits: 'credits.html' } } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
