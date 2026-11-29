// 스캔본 PDF(글자층이 없는 사진 PDF) → 쪽마다 사진으로 만들어 글자 읽기(OCR)로 넘긴다.
//  1) 쪽이 옆으로 누워 있는 스캔이 많아서, 몇 쪽을 작게 읽어 보며 어느 방향으로 돌려야 글자가 읽히는지 찾는다
//  2) 한 장에 책 두 쪽이 펼쳐 찍힌(가로로 긴) 쪽은 가운데에서 왼쪽 · 오른쪽 두 쪽으로 나눈다
//  3) 위에서 만든 똑바른 사진들을 기존 「사진으로 책 만들기」(createImageBook)에 넘긴다
import type * as PdfJs from 'pdfjs-dist'
import { pdfjs } from './pdfjs'
import { Cancelled, type BuildProgress } from './bookBuilders'
import { scoreImage } from './ocr'

const FINAL_EDGE = 2400 // 쪽 사진의 긴 변(글자 읽기에 충분하고 폰 메모리에 부담이 적은 크기)
const PROBE_EDGE = 1300 // 방향을 찾을 때 쓰는 작은 사진의 긴 변
const GOOD_SCORE = 25 // 이 정도 단어가 읽히면 방향이 맞다고 본다
const OK_SCORE = 8

type Rot = 0 | 90 | 180 | 270

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('쪽 사진을 만들지 못했어요.'))), 'image/jpeg', quality))
}

async function renderPage(page: PdfJs.PDFPageProxy, longEdge: number, rot: Rot): Promise<HTMLCanvasElement> {
  const rotation = (page.rotate + rot) % 360
  const base = page.getViewport({ scale: 1, rotation })
  const viewport = page.getViewport({ scale: longEdge / Math.max(base.width, base.height), rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('쪽 사진을 만들지 못했어요.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return canvas
}

function free(c: HTMLCanvasElement) {
  c.width = 0
  c.height = 0
}

/** 어느 방향으로 돌리면 글자가 읽히는지 몇 쪽을 작게 읽어 보고 정한다(한 번 정하면 모든 쪽에 같게 적용) */
async function detectRotation(doc: PdfJs.PDFDocumentProxy, tick: (s: string, p: number) => void, token: { cancelled: boolean }): Promise<Rot> {
  const n = doc.numPages
  const samples = [...new Set([Math.min(1, n - 1), Math.min(2, n - 1), Math.floor(n / 2), 0, n - 1])]
  let best: { rot: Rot; score: number } = { rot: 0, score: -1 }
  for (let si = 0; si < samples.length; si++) {
    const page = await doc.getPage(samples[si] + 1)
    for (const rot of [0, 90, 270, 180] as Rot[]) {
      if (token.cancelled) throw new Cancelled()
      tick('checking orientation', (si * 4) / (samples.length * 4))
      const c = await renderPage(page, PROBE_EDGE, rot)
      const blob = await toBlob(c, 0.8)
      free(c)
      const score = await scoreImage(blob)
      if (score > best.score) best = { rot, score }
      if (score >= GOOD_SCORE) return rot
    }
    if (best.score >= OK_SCORE) return best.rot
  }
  return best.rot
}

/** 똑바로 세운 쪽 사진이 가로로 긴 펼침면이면 가운데에서 둘로 나눈다. 아니면 그대로 한 장. */
async function splitSpread(canvas: HTMLCanvasElement): Promise<HTMLCanvasElement[]> {
  const W = canvas.width
  const H = canvas.height
  const aspect = W / H
  if (aspect < 1.15) return [canvas]
  // 가운데 근처에서 잉크(어두운 점)가 가장 적은 세로줄을 찾는다
  const sw = 400
  const sh = Math.max(1, Math.round((H / W) * sw))
  const small = document.createElement('canvas')
  small.width = sw
  small.height = sh
  const sctx = small.getContext('2d', { willReadFrequently: true })
  if (!sctx) return [canvas]
  sctx.drawImage(canvas, 0, 0, sw, sh)
  const data = sctx.getImageData(0, 0, sw, sh).data
  const ink = new Array<number>(sw).fill(0)
  for (let y = Math.floor(sh * 0.05); y < Math.floor(sh * 0.95); y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4
      if ((data[i] + data[i + 1] + data[i + 2]) / 3 < 140) ink[x]++
    }
  }
  free(small)
  const smooth = (x: number) => {
    let s = 0
    for (let k = -3; k <= 3; k++) s += ink[Math.min(sw - 1, Math.max(0, x + k))]
    return s / 7
  }
  let gx = Math.round(sw / 2)
  let gv = Infinity
  for (let x = Math.floor(sw * 0.42); x <= Math.ceil(sw * 0.58); x++) {
    const v = smooth(x)
    if (v < gv) {
      gv = v
      gx = x
    }
  }
  const avg = ink.reduce((a, b) => a + b, 0) / sw
  const clean = avg > 0 && gv < avg * 0.5
  // 아주 가로로 긴 쪽(펼침면)은 항상 나누고, 조금 긴 쪽은 가운데가 깨끗할 때만 나눈다
  if (aspect < 1.3 && !clean) return [canvas]
  const cut = clean ? Math.round((gx / sw) * W) : Math.round(W / 2)
  const halves: HTMLCanvasElement[] = []
  for (const [x0, x1] of [
    [0, cut],
    [cut, W],
  ]) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, x1 - x0)
    c.height = H
    c.getContext('2d')?.drawImage(canvas, x0, 0, x1 - x0, H, 0, 0, x1 - x0, H)
    halves.push(c)
  }
  free(canvas)
  return halves
}

/** 거의 하얀 쪽(뒷면 · 빈 쪽)인지 */
function isBlank(canvas: HTMLCanvasElement): boolean {
  const s = document.createElement('canvas')
  s.width = 100
  s.height = Math.max(1, Math.round((canvas.height / canvas.width) * 100))
  const ctx = s.getContext('2d', { willReadFrequently: true })
  if (!ctx) return false
  ctx.drawImage(canvas, 0, 0, s.width, s.height)
  const d = ctx.getImageData(0, 0, s.width, s.height).data
  let dark = 0
  for (let i = 0; i < d.length; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 150) dark++
  free(s)
  return dark / (d.length / 4) < 0.004
}

/** 스캔본 PDF의 모든 쪽을 똑바로 세운 사진(JPEG)들로 만든다(펼침면은 두 쪽으로). */
export async function pdfToPageImages(data: ArrayBuffer, onProgress: (p: BuildProgress) => void, token: { cancelled: boolean }): Promise<Blob[]> {
  const doc = await pdfjs.getDocument({ data }).promise
  const total = doc.numPages
  try {
    const rot = await detectRotation(doc, (status, p) => onProgress({ i: 0, n: total, status, p }), token)
    const out: Blob[] = []
    for (let n = 1; n <= total; n++) {
      if (token.cancelled) throw new Cancelled()
      onProgress({ i: n, n: total, status: 'rendering pdf', p: 0 })
      const page = await doc.getPage(n)
      const canvas = await renderPage(page, FINAL_EDGE, rot)
      for (const c of await splitSpread(canvas)) {
        if (!isBlank(c)) out.push(await toBlob(c, 0.9))
        free(c)
      }
      page.cleanup()
      // 화면이 멈추지 않게 숨 돌리기
      await new Promise((r) => setTimeout(r, 0))
    }
    if (!out.length) throw new Error('쪽 사진을 만들지 못했어요. 비어 있는 PDF일 수 있어요.')
    return out
  } finally {
    await doc.destroy()
  }
}
