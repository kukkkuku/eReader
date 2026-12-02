import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const require = createRequire(import.meta.url)

// 사진 속 글자 읽기(OCR)에 쓰는 파일을 앱에 함께 담는다(폰이 외부 서버에 의존하지 않도록).
//  - worker: Tesseract.js 작업 스크립트, core: 인식 엔진(WASM), eng.traineddata.gz: 영어 학습 데이터(LSTM)
function ocrAssets(): Plugin {
  const tessDir = path.dirname(require.resolve('tesseract.js/package.json'))
  const coreDir = path.dirname(require.resolve('tesseract.js-core/package.json'))
  const dataDir = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int')
  const files: Record<string, string> = {
    'ocr/worker.min.js': path.join(tessDir, 'dist/worker.min.js'),
    'ocr/tesseract-core-simd-lstm.wasm.js': path.join(coreDir, 'tesseract-core-simd-lstm.wasm.js'),
    'ocr/tesseract-core-lstm.wasm.js': path.join(coreDir, 'tesseract-core-lstm.wasm.js'),
    'ocr/eng.traineddata.gz': path.join(dataDir, 'eng.traineddata.gz'),
  }
  return {
    name: 'ocr-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0].replace(/^\//, '')
        const file = files[url]
        if (!file) return next()
        res.setHeader('Content-Type', url.endsWith('.js') ? 'text/javascript' : 'application/gzip')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [name, file] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName: name, source: readFileSync(file) })
      }
    },
  }
}

// base './' = 저장소 이름이 뭐든(GitHub Pages 하위 경로 포함) 같은 빌드가 동작한다.
// 지금 보는 앱이 어느 빌드인지 설정 창에서 확인할 수 있게(배포가 반영됐는지 볼 때 쓴다)
const BUILD_ID = (process.env.GITHUB_SHA ?? 'local').slice(0, 7)
const BUILD_TIME = new Date().toISOString()
// 사람이 알아보는 버전: 「큰 번호.작은 번호」는 package.json의 version(기능을 크게 바꿀 때 올린다), 끝 번호는 배포 때마다 1씩 오른다(GitHub 배포 번호)
const BUILD_VERSION = `v${(JSON.parse(readFileSync('package.json', 'utf8')).version as string).split('.').slice(0, 2).join('.')}.${process.env.GITHUB_RUN_NUMBER ?? '0'}`

export default defineConfig({
  base: './',
  define: { __BUILD_VERSION__: JSON.stringify(BUILD_VERSION), __BUILD_ID__: JSON.stringify(BUILD_ID), __BUILD_TIME__: JSON.stringify(BUILD_TIME) },
  plugins: [
    react(),
    ocrAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '영어 서재',
        short_name: '영어 서재',
        description: '영어 PDF · 사진을 책처럼 읽고 단어를 모으는 앱',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f5f3ee',
        theme_color: '#2d4a5b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,mjs}'],
        // OCR 파일은 크므로(약 7MB) 처음 설치 때 받지 않고, 처음 쓸 때 받아 두었다가 이후 오프라인에서도 쓴다
        globIgnores: ['ocr/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-assets', expiration: { maxEntries: 8 } },
          },
        ],
      },
    }),
  ],
})
