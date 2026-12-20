import process from 'node:process'

import { defineConfig, devices } from '@playwright/test'

// Les tests de bout en bout tournent dans l'image `e2e` (navigateurs dans Docker) et ne touchent JAMAIS un vrai back :
// chaque test intercepte /api (voir e2e/aides). Le serveur de developpement est lance ici, sur son propre port.
const port = Number(process.env.FRONT_PORT ?? 18174)

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'on-first-retry',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  },
  projects: [
    // Telephone : projet par defaut, tous les tests y passent une fois.
    {
      name: 'telephone',
      testIgnore: /captures\.spec\.ts|reel\.spec\.ts/,
      grepInvert: /@webkit|@bureau/,
      use: { ...devices['Pixel 7'] },
    },
    // Safari (iPhone), Firefox et bureau : seulement les tests etiquetes @webkit / @moteur / @bureau.
    // @moteur : le moteur de dessin doit donner les memes empreintes dans les trois moteurs (Chromium = projet telephone).
    {
      name: 'webkit',
      testIgnore: /captures\.spec\.ts|reel\.spec\.ts/,
      grep: /@webkit|@moteur/,
      use: { ...devices['iPhone 14'] },
    },
    {
      name: 'firefox',
      testIgnore: /captures\.spec\.ts|reel\.spec\.ts/,
      grep: /@moteur/,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'bureau',
      testIgnore: /captures\.spec\.ts|reel\.spec\.ts/,
      grep: /@bureau/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Parcours contre le VRAI back (make e2e-reel) : jamais dans `make e2e`.
    {
      name: 'reel',
      testMatch: /reel\.spec\.ts/,
      use: { ...devices['Pixel 7'] },
    },
    // Captures d'ecran lues avant de conclure (make e2e-visual) : jamais dans `make e2e`.
    {
      name: 'captures',
      testMatch: /captures\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { FRONT_PORT: String(port), VITE_POLLING: '0' },
  },
})
