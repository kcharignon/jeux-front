import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Le navigateur ne parle qu'a UNE origine (ce serveur) : /api est relaye vers le back, /ws vers son serveur temps reel
// (deux processus du back, deux ports). Les adresses viennent de BACK_URL et REALTIME_URL (compose.yaml, .env), jamais du code (ADR 0008).
const adresseBack = process.env.BACK_URL ?? 'http://host.docker.internal:18080'
const adresseTempsReel = process.env.REALTIME_URL ?? 'http://host.docker.internal:18081'
const port = Number(process.env.FRONT_PORT ?? 18173)

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port,
    strictPort: true,
    watch: {
      // Sous WSL, les changements de fichiers ne sont pas toujours vus : on interroge le disque.
      usePolling: process.env.VITE_POLLING === '1',
      interval: 300,
    },
    proxy: {
      '/api': {
        target: adresseBack,
        configure(proxy) {
          proxy.on('error', (erreur) => {
            console.error(
              `[proxy] le back ne repond pas sur ${adresseBack} (${erreur.message}). ` +
                'Lance-le (make start dans jeux-back) ou change BACK_URL.',
            )
          })
        },
      },
      '/ws': {
        target: adresseTempsReel,
        ws: true,
        configure(proxy) {
          proxy.on('error', (erreur) => {
            console.error(
              `[proxy] le serveur temps reel ne repond pas sur ${adresseTempsReel} (${erreur.message}). ` +
                'Lance-le (make realtime dans jeux-back) ou change REALTIME_URL. La salle reste lue toutes les 3 secondes.',
            )
          })
        },
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port,
    strictPort: true,
  },
})
