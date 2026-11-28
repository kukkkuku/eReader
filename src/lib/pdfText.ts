import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Paragraph } from './types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

interface Line {
  text: string
  x0: number
  x1: number
  y: number
  size: number
}

interface PageLines {
  lines: Line[]
  maxWidth: number
  minX: number
  gap: number
}

export interface ExtractResult {
  paragraphs: Paragraph[]
  chars: number
  cover?: string
  pageTotal: number
}

const END_PUNCT = /[.!?…:;"”’')\]]\s*$/

const LIGATURES: Record<string, string> = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' }
function fixLigatures(s: string): string {
  return s.replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c] ?? c)
}

function median(nums: number[]): number {
  if (!nums.length) return 0
  const s = [...nums].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function buildLines(items: { str: string; x: number; y: number; w: number; h: number }[]): Line[] {
  // 위에서 아래(y가 큰 쪽이 위), 같은 줄은 왼쪽에서 오른쪽
  const sorted = items.filter((i) => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: { y: number; its: typeof sorted }[] = []
  for (const it of sorted) {
    const row = rows.find((r) => Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.4))
    if (row) row.its.push(it)
    else rows.push({ y: it.y, its: [it] })
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const its = r.its.sort((a, b) => a.x - b.x)
      let text = ''
      let prevEnd = its[0].x
      for (const it of its) {
        const gap = it.x - prevEnd
        const needSpace = text !== '' && !text.endsWith(' ') && !it.str.startsWith(' ') && gap > it.h * 0.18
        text += (needSpace ? ' ' : '') + it.str
        prevEnd = it.x + it.w
      }
      const last = its[its.length - 1]
      return {
        text: fixLigatures(text.replace(/\s+/g, ' ').trim()),
        x0: its[0].x,
        x1: last.x + last.w,
        y: r.y,
        size: median(its.map((i) => i.h)),
      }
    })
    .filter((l) => l.text !== '')
}

async function renderCover(doc: pdfjs.PDFDocumentProxy): Promise<string | undefined> {
  try {
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 240 / base.width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
    return canvas.toDataURL('image/jpeg', 0.7)
  } catch {
    return undefined
  }
}

function norm(s: string): string {
  return s.replace(/\d+/g, '#').toLowerCase()
}

export async function extractPdf(
  data: ArrayBuffer,
  onProgress?: (done: number, total: number) => void,
): Promise<ExtractResult> {
  const doc = await pdfjs.getDocument({ data }).promise
  const total = doc.numPages
  const pages: PageLines[] = []

  for (let n = 1; n <= total; n++) {
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    const items = content.items
      .filter((i): i is Extract<typeof i, { str: string }> => 'str' in i)
      .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height }))
    const lines = buildLines(items)
    const gaps: number[] = []
    for (let k = 1; k < lines.length; k++) gaps.push(lines[k - 1].y - lines[k].y)
    pages.push({
      lines,
      maxWidth: Math.max(0, ...lines.map((l) => l.x1 - l.x0)),
      minX: lines.length ? Math.min(...lines.map((l) => l.x0)) : 0,
      gap: median(gaps.filter((g) => g > 0)),
    })
    onProgress?.(n, total)
    // 화면이 멈추지 않게 가끔 쉬어 준다
    if (n % 5 === 0) await new Promise((r) => setTimeout(r, 0))
  }

  const cover = await renderCover(doc)
  await doc.destroy()

  // 머리말 · 꼬리말(쪽마다 반복되는 맨 위 · 맨 아래 줄, 쪽번호) 제거
  const counts = new Map<string, number>()
  for (const p of pages) {
    const edge = new Set<string>()
    if (p.lines[0]) edge.add(norm(p.lines[0].text))
    if (p.lines.length > 1) edge.add(norm(p.lines[p.lines.length - 1].text))
    for (const e of edge) counts.set(e, (counts.get(e) ?? 0) + 1)
  }
  const repeated = new Set([...counts].filter(([, c]) => total >= 4 && c >= Math.max(3, total * 0.3)).map(([k]) => k))
  for (const p of pages) {
    const keep = p.lines.filter((l, idx) => {
      const isEdge = idx === 0 || idx === p.lines.length - 1
      if (!isEdge) return true
      if (/^[\divxlc\s\-–—.]{1,8}$/i.test(l.text)) return false // 쪽번호
      return !repeated.has(norm(l.text))
    })
    p.lines = keep
  }

  // 본문 글자 크기(글자 수로 가중한 중앙값)
  const sizes: number[] = []
  for (const p of pages) for (const l of p.lines) for (let k = 0; k < Math.min(l.text.length, 200); k += 10) sizes.push(l.size)
  const body = median(sizes) || 10

  const paragraphs: Paragraph[] = []
  let cur: { text: string; heading: boolean; lastShort: boolean } | null = null
  const flush = () => {
    if (cur && cur.text.trim()) paragraphs.push(cur.heading ? { t: cur.text.trim(), h: true } : { t: cur.text.trim() })
    cur = null
  }

  for (const p of pages) {
    let prev: Line | null = null
    let first = true
    for (const l of p.lines) {
      const heading = l.size > body * 1.25 && l.text.length < 140
      const short = p.maxWidth > 0 && l.x1 - l.x0 < p.maxWidth * 0.8
      let startNew = false
      if (!cur) startNew = true
      else if (heading !== cur.heading) startNew = true
      else if (heading) startNew = false
      else if (prev) {
        const gapBig = p.gap > 0 && prev.y - l.y > p.gap * 1.6
        const indent = l.x0 > p.minX + l.size * 0.8
        startNew = gapBig || (cur.lastShort && END_PUNCT.test(cur.text)) || (indent && END_PUNCT.test(cur.text))
      } else if (first) {
        // 쪽이 바뀌는 자리: 앞 문단이 문장 끝으로 마쳤고 줄이 짧았으면 새 문단
        startNew = cur.lastShort && END_PUNCT.test(cur.text)
      }
      if (startNew) {
        flush()
        cur = { text: l.text, heading, lastShort: short }
      } else if (cur) {
        if (cur.text.endsWith('-') && /^[a-z]/.test(l.text)) cur.text = cur.text.slice(0, -1) + l.text
        else cur.text += ' ' + l.text
        cur.lastShort = short
      }
      prev = l
      first = false
    }
  }
  flush()

  const chars = paragraphs.reduce((n, p) => n + p.t.length, 0)
  return { paragraphs, chars, cover, pageTotal: total }
}
