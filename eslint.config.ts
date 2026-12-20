import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import pluginPlaywright from 'eslint-plugin-playwright'
import pluginVitest from '@vitest/eslint-plugin'
import pluginOxlint from 'eslint-plugin-oxlint'
import skipFormatting from 'eslint-config-prettier/flat'

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{vue,ts,mts,tsx}'],
  },

  globalIgnores([
    '**/dist/**',
    '**/coverage/**',
    '**/captures/**',
    '**/playwright-report/**',
    '**/test-results/**',
    'src/api/schema.d.ts',
  ]),

  ...pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,

  {
    // Un pseudo ou un nom de salle n'est jamais du HTML (CLAUDE.md).
    name: 'app/pas-de-html-injecte',
    files: ['src/**/*.{vue,ts}'],
    rules: {
      'vue/no-v-html': 'error',
    },
  },

  {
    ...pluginPlaywright.configs['flat/recommended'],
    files: ['e2e/**/*.{test,spec}.{js,ts,jsx,tsx}'],
    rules: {
      ...pluginPlaywright.configs['flat/recommended'].rules,
      // Jamais de pause fixe : on attend un etat visible.
      'playwright/no-wait-for-timeout': 'error',
    },
  },

  {
    ...pluginVitest.configs.recommended,
    files: ['src/**/*.test.ts', 'tests/**/*.ts'],
  },

  ...pluginOxlint.buildFromOxlintConfigFile('.oxlintrc.json'),

  skipFormatting,
)
