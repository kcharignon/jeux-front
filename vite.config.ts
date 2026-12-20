import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Le navigateur ne parle qu'a UNE origine (ce serveur) : /api et /ws sont relayes vers le back.
// L'adresse du back vient de BACK_URL (compose.yaml, .env), jamais du code (ADR 0008).
const adresseBack = process.env.BACK_URL ?? 'http://host.docker.internal:18080'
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
        target: adresseBack,
        ws: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port,
    strictPort: true,
  },
})
