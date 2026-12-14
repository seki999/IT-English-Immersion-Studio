import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const manifestsDir = fileURLToPath(new URL('./content/manifests', import.meta.url))

/**
 * Serves content/manifests/*.json at <base>content/manifests/ in dev and copies
 * them into dist, so a newly generated image manifest can be picked up at runtime
 * (Codex updates the manifest; the app re-fetches it without a code change).
 */
function contentManifests(): Plugin {
  return {
    name: 'iteis-content-manifests',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/\/content\/manifests\/([a-z0-9-]+\.json)/)
        if (!m) return next()
        try {
          res.setHeader('Content-Type', 'application/json')
          res.end(readFileSync(join(manifestsDir, m[1])))
        } catch {
          next()
        }
      })
    },
    generateBundle() {
      for (const f of readdirSync(manifestsDir).filter((x) => x.endsWith('.json')))
        this.emitFile({ type: 'asset', fileName: `content/manifests/${f}`, source: readFileSync(join(manifestsDir, f)) })
    },
  }
}

// GitHub Pages project site lives under /IT-English-Immersion-Studio/.
// Override with BASE_PATH=/ for other hosts.
const base = process.env.BASE_PATH ?? '/IT-English-Immersion-Studio/'

export default defineConfig({
  base,
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@content': fileURLToPath(new URL('./content', import.meta.url)),
    },
  },
  plugins: [
    vue(),
    contentManifests(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['assets/icons/*.svg', 'assets/icons/*.png'],
      manifest: {
        name: 'IT English Immersion Studio',
        short_name: 'IT English',
        description: 'Master English for your IT career — interviews, meetings, technical English.',
        theme_color: '#0f172a',
        background_color: '#0b1120',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'assets/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,json,woff2}'],
        // generated images and audio are cached on first view (runtime CacheFirst), not at install
        globIgnores: ['assets/images/**', 'assets/audio/**', 'assets/models/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/images/') || url.pathname.includes('/assets/audio/'),
            handler: 'CacheFirst',
            options: { cacheName: 'iteis-media', expiration: { maxEntries: 800 } },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three'
          if (id.includes('/content/')) return 'content'
        },
      },
    },
  },
})
