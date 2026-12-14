import { coverageConfigDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json', 'html'],
      // `index.ts` wires process signals and environment-specific adapters.
      exclude: ['src/test/**', 'src/index.ts', ...coverageConfigDefaults.exclude],
    },
  },
});
