import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function sitoFontPreloadPlugin(): Plugin {
  return {
    name: 'sito-font-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.filename.endsWith('home.html')) return html
        const fontAsset = Object.values(ctx.bundle).find(
          (item) =>
            item.type === 'asset' &&
            item.fileName.includes('sito-colander-variable') &&
            item.fileName.endsWith('.ttf'),
        )
        if (!fontAsset) return html
        const href = `${ctx.server?.config.base ?? '/lfuk-prijimacky-testovac/'}${fontAsset.fileName}`
        return {
          html,
          tags: [
            {
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'font',
                type: 'font/ttf',
                href,
                crossorigin: 'anonymous',
              },
              injectTo: 'head',
            },
          ],
        }
      },
    },
  }
}

export default defineConfig({
  base: '/lfuk-prijimacky-testovac/',
  plugins: [
    react(),
    tailwindcss(),
    sitoFontPreloadPlugin(),
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        home: resolve(__dirname, 'home.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('OtazkyBio.json')) return 'data-bio';
          if (id.includes('OtazkyChem.json')) return 'data-chem';
          if (id.includes('sourceImageUtils')) return 'source-images';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
})
