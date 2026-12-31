import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Stamps dist/sw.js with a hash of this build's asset list, so every deploy ships a
// byte-different service worker → browsers install it → it precaches the new
// bundles and prunes the old ones (public/sw.js).
const swBuildId = (): Plugin => ({
  name: 'sw-build-id',
  apply: 'build',
  closeBundle() {
    const dist = new URL('./dist/', import.meta.url)
    const id = createHash('sha256').update(readFileSync(new URL('asset-manifest.json', dist))).digest('hex').slice(0, 12)
    const sw = new URL('sw.js', dist)
    writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD__', id))
  },
})

// The shared Dawn chrome style region must ship byte-for-byte as the
// component renders it (the fleet live check compares it). Vite minifies
// inline <style> in index.html, so put the source region back after the
// HTML transform. Fails the build if the region is missing (pattern: clipbin).
const dawnChromeStyle = (): Plugin => ({
  name: 'dawn-chrome-style-verbatim',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const re = /<!--dawn-chrome:style-->[\s\S]*?<!--\/dawn-chrome:style-->/
      const src = re.exec(readFileSync(new URL('./index.html', import.meta.url), 'utf8'))
      if (!src || !re.test(html)) throw new Error('dawn-chrome: style region missing from index.html')
      return html.replace(re, () => src[0])
    },
  },
})


// Injects the Doc screen's chunk graph into index.html's preload script
// (placeholder /*__DOC_CHUNKS__*/), so a /doc/* landing modulepreloads it in
// parallel with the entry bundle. Fails the build if the chunk or the
// placeholder is missing — a silent miss would re-add the landing round trip
// Doc was kept eager for (aacdaa8) with nobody noticing.
const docPreload = (): Plugin => ({
  name: 'doc-chunk-preload',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      const chunks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === 'chunk')
      const doc = chunks.find((c) => c.facadeModuleId?.endsWith('/screens/Doc.tsx'))
      if (!doc) throw new Error('doc-chunk-preload: Doc chunk not found in bundle')
      const byName = new Map(chunks.map((c) => [c.fileName, c]))
      const files = new Set<string>()
      const walk = (name: string) => {
        if (files.has(name)) return
        files.add(name)
        byName.get(name)?.imports.forEach(walk)
      }
      walk(doc.fileName)
      const list = JSON.stringify([...files].map((f) => '/' + f))
      if (!html.includes('/*__DOC_CHUNKS__*/')) throw new Error('doc-chunk-preload: placeholder missing in index.html')
      return html.replace('[];/*__DOC_CHUNKS__*/', () => list + ';')
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), swBuildId(), dawnChromeStyle(), docPreload()],
  // String form = file name inside dist/ (default lives in the .vite/ dot-directory).
  build: { manifest: 'asset-manifest.json' },
  server: {
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
})
