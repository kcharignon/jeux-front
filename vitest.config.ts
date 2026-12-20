import { fileURLToPath } from 'node:url'

import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts'],
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      setupFiles: ['tests/setup.ts'],
      // Une sortie propre est exigee : le moindre console.warn / console.error fait echouer le test (tests/setup.ts).
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/main.ts'],
        reporter: ['text-summary', 'text'],
        // CLIQUET : ces seuils ne baissent jamais. On les remonte quand la mesure le permet.
        thresholds: {
          statements: 98,
          branches: 96,
          functions: 97,
          lines: 99,
        },
      },
    },
  }),
)
