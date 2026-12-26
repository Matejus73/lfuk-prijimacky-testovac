import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function studyMaterialsServerPlugin(): Plugin {
  const studyDir = resolve(import.meta.dirname, 'study-materials')
  const bboxDir = resolve(studyDir, '.bbox-cache')
  const catalogPath = resolve(import.meta.dirname, 'src/data/studyCatalog.json')

  let cachedCatalogMtime = -1
  let cachedCatalogMap = new Map<string, string>()

  const getCatalogMap = (): Map<string, string> => {
    try {
      const stat = statSync(catalogPath)
      if (stat.mtimeMs === cachedCatalogMtime) {
        return cachedCatalogMap
      }
      const items = JSON.parse(readFileSync(catalogPath, 'utf-8')) as Array<{
        id?: string
        relativePath?: string
      }>
      const nextMap = new Map<string, string>()
      for (const item of items) {
        if (typeof item.id === 'string' && typeof item.relativePath === 'string') {
          nextMap.set(item.id, item.relativePath)
        }
      }
      cachedCatalogMtime = stat.mtimeMs
      cachedCatalogMap = nextMap
      return nextMap
    } catch {
      return cachedCatalogMap
    }
  }

  const serveMiddleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = (req.url ?? '').split('?')[0]

    // Serve whitelisted bbox cache JSON files (search index & per-material word boxes)
    const bboxMatch = rawUrl.match(/\/study-materials\/\.bbox-cache\/([^/]+)$/)
    if (bboxMatch) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405
        res.setHeader('Allow', 'GET, HEAD')
        res.end('Method Not Allowed')
        return
      }
      let bboxToken: string
      try {
        bboxToken = decodeURIComponent(bboxMatch[1])
      } catch {
        res.statusCode = 400
        res.end('Bad Request')
        return
      }
      if (!bboxToken.endsWith('.json')) {
        res.statusCode = 404
        res.end('Not found')
        return
      }
      const catalogMap = getCatalogMap()
      const baseName = bboxToken.slice(0, -5)
      if (baseName !== '_search_index' && !catalogMap.has(baseName)) {
        res.statusCode = 404
        res.end('Unknown bbox resource')
        return
      }
      const bboxPath = resolve(bboxDir, `${baseName}.json`)
      if (!bboxPath.startsWith(`${bboxDir}${sep}`) || !existsSync(bboxPath)) {
        res.statusCode = 404
        res.end('Bbox cache file not found')
        return
      }
      let bboxSize: number
      try {
        const stat = statSync(bboxPath)
        if (!stat.isFile()) {
          res.statusCode = 404
          res.end('Bbox cache file not found')
          return
        }
        bboxSize = stat.size
      } catch {
        res.statusCode = 404
        res.end('Bbox cache file not found')
        return
      }
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=3600')
      res.setHeader('Content-Length', bboxSize)
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      const stream = createReadStream(bboxPath)
      res.on('close', () => {
        if (!stream.destroyed) stream.destroy()
      })
      stream.on('error', () => {
        if (!res.headersSent) {
          res.statusCode = 500
          res.end('Error reading bbox cache')
        } else {
          res.destroy()
        }
      })
      stream.pipe(res)
      return
    }

    const match = rawUrl.match(/\/study-materials\/([^/]+)$/)
    if (!match) return next()

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405
      res.setHeader('Allow', 'GET, HEAD')
      res.end('Method Not Allowed')
      return
    }

    let token: string
    try {
      token = decodeURIComponent(match[1])
    } catch {
      res.statusCode = 400
      res.end('Bad Request')
      return
    }

    const catalogMap = getCatalogMap()

    if (token === '_availability.json') {
      const availableIds: string[] = []
      for (const [id, relPath] of catalogMap.entries()) {
        const full = resolve(studyDir, relPath)
        if (!full.startsWith(`${studyDir}${sep}`)) continue
        try {
          if (statSync(full).isFile()) {
            availableIds.push(id)
          }
        } catch {
          // Missing or inaccessible file
        }
      }
      const body = JSON.stringify({ availableIds })
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Length', Buffer.byteLength(body))
      if (req.method === 'HEAD') {
        res.end()
      } else {
        res.end(body)
      }
      return
    }

    if (!token.endsWith('.pdf')) return next()
    const materialId = token.slice(0, -4)
    const relPath = catalogMap.get(materialId)
    if (!relPath) {
      res.statusCode = 404
      res.end('Unknown study material')
      return
    }

    const fullPath = resolve(studyDir, relPath)
    if (!fullPath.startsWith(`${studyDir}${sep}`) || !existsSync(fullPath)) {
      res.statusCode = 404
      res.end('Study material file not found locally')
      return
    }

    let fileSize: number
    try {
      const stat = statSync(fullPath)
      if (!stat.isFile()) {
        res.statusCode = 404
        res.end('Study material file not found locally')
        return
      }
      fileSize = stat.size
    } catch {
      res.statusCode = 404
      res.end('Study material file not found locally')
      return
    }

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.setHeader('Content-Disposition', 'inline')

    const pipeStream = (options?: { start: number; end: number }) => {
      const stream = createReadStream(fullPath, options)
      const cleanup = () => {
        if (!stream.destroyed) {
          stream.destroy()
        }
      }
      res.on('close', cleanup)
      stream.on('error', () => {
        if (!res.headersSent) {
          res.statusCode = 500
          res.end('Error reading study material')
        } else {
          res.destroy()
        }
      })
      stream.pipe(res)
    }

    const rangeHeader = req.headers.range
    if (rangeHeader) {
      if (rangeHeader.includes(',')) {
        res.statusCode = 416
        res.setHeader('Content-Range', `bytes */${fileSize}`)
        res.end()
        return
      }
      const rangeMatch = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/)
      if (!rangeMatch || (rangeMatch[1] === '' && rangeMatch[2] === '')) {
        res.statusCode = 416
        res.setHeader('Content-Range', `bytes */${fileSize}`)
        res.end()
        return
      }

      let start: number
      let end: number
      if (rangeMatch[1] === '') {
        // Suffix byte range (RFC 9110): last N bytes
        const suffixLen = Number.parseInt(rangeMatch[2], 10)
        if (!Number.isFinite(suffixLen) || suffixLen <= 0 || fileSize === 0) {
          res.statusCode = 416
          res.setHeader('Content-Range', `bytes */${fileSize}`)
          res.end()
          return
        }
        start = Math.max(0, fileSize - suffixLen)
        end = fileSize - 1
      } else {
        start = Number.parseInt(rangeMatch[1], 10)
        end = rangeMatch[2]
          ? Math.min(Number.parseInt(rangeMatch[2], 10), fileSize - 1)
          : fileSize - 1
      }

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= fileSize) {
        res.statusCode = 416
        res.setHeader('Content-Range', `bytes */${fileSize}`)
        res.end()
        return
      }

      res.statusCode = 206
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`)
      res.setHeader('Content-Length', end - start + 1)
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      pipeStream({ start, end })
      return
    }

    res.statusCode = 200
    res.setHeader('Content-Length', fileSize)
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    pipeStream()
  }

  return {
    name: 'study-materials-local-server',
    configureServer(server) {
      server.middlewares.use(serveMiddleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveMiddleware)
    },
  }
}

export default defineConfig({
  base: '/lfuk-prijimacky-testovac/',
  json: {
    stringify: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    studyMaterialsServerPlugin(),
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        home: resolve(import.meta.dirname, 'home.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('OtazkyBio.json')) return 'data-bio';
          if (id.includes('OtazkyChem.json')) return 'data-chem';
          if (id.includes('studyLinksBio.json')) return 'study-links-bio';
          if (id.includes('studyLinksChem.json')) return 'study-links-chem';
          if (id.includes('studyOptionLinksBio.json')) return 'study-option-links-bio';
          if (id.includes('studyOptionLinksChem.json')) return 'study-option-links-chem';
          if (id.includes('studyGlossary.json')) return 'study-glossary';
          if (id.includes('sourceImageUtils')) return 'source-images';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
})
