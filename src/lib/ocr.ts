// 사진 속 글자 읽기(OCR). Tesseract.js(영어)를 폰 안에서 돌린다. 사진은 어디로도 보내지 않는다.
import { createWorker, type Worker } from 'tesseract.js'
import type { OcrWord, Paragraph } from './types'

export interface OcrResult {
  words: OcrWord[]
  /** 재배열 보기용 문단 */
  paragraphs: Paragraph[]
  chars: number
}

let workerP: Promise<Worker> | null = null
let onStatus: ((s: string, p: number) => void) | null = null

function assetBase(): string {
  return new URL('ocr/', document.baseURI).href
}

function getWorker(): Promise<Worker> {
  workerP ??= (async () => {
    const base = assetBase()
    // 1 = LSTM 전용(정확도 좋고 파일이 작음)
    const w = await createWorker('eng', 1, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base,
      gzip: true,
      logger: (m: { status: string; progress: number }) => onStatus?.(m.status, m.progress),
    })
    return w
  })().catch((e) => {
    workerP = null // 실패하면 다음에 다시 시도
    throw e
  })
  return workerP
}

interface TessWord {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}
interface TessLine {
  text: string
  bbox: { x0: number; y0: number; x1: number; y1: number }
  words: TessWord[]
}
interface TessPara {
  lines: TessLine[]
}
interface TessBlock {
  paragraphs: TessPara[]
}

function median(nums: number[]): number {
  if (!nums.length) return 0
  const s = [...nums].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** 사진 한 장의 글자를 읽는다. status는 「모델 불러오는 중 / 글자 읽는 중」 같은 진행 상황. */
export async function recognizeImage(image: Blob, status?: (s: string, p: number) => void): Promise<OcrResult> {
  onStatus = status ?? null
  const worker = await getWorker()
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true, hocr: false, tsv: false })
  const blocks = ((data as unknown as { blocks?: TessBlock[] }).blocks ?? []) as TessBlock[]

  const words: OcrWord[] = []
  const lineHeights: number[] = []
  for (const b of blocks) for (const p of b.paragraphs) for (const l of p.lines) lineHeights.push(l.bbox.y1 - l.bbox.y0)
  const bodyH = median(lineHeights) || 20

  const paragraphs: Paragraph[] = []
  for (const b of blocks) {
    for (const p of b.paragraphs) {
      let text = ''
      let tall = 0
      for (const l of p.lines) {
        for (const w of l.words) {
          const t = w.text.trim()
          if (!t || w.confidence < 25) continue // 알아보기 어려운 조각은 버린다
          words.push({ t, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, lh: l.bbox.y1 - l.bbox.y0 })
        }
        const lt = l.words.filter((w) => w.text.trim() && w.confidence >= 25).map((w) => w.text.trim()).join(' ')
        if (!lt) continue
        tall = Math.max(tall, l.bbox.y1 - l.bbox.y0)
        // 줄 끝 하이픈으로 나뉜 단어는 이어 붙인다
        if (text.endsWith('-') && /^[a-z]/.test(lt)) text = text.slice(0, -1) + lt
        else text = text ? `${text} ${lt}` : lt
      }
      text = text.replace(/\s+/g, ' ').trim()
      // 삽화 · 무늬를 글자로 잘못 읽은 잡글(영어 단어 모양이 거의 없는 문단)은 버린다
      const toks = text.split(' ').filter(Boolean)
      const wordish = toks.filter((t) => /^[‘'“"(]?[A-Za-z][A-Za-z’'-]*[.,!?;:”"’)]*$/.test(t)).length
      if (toks.length >= 4 && wordish / toks.length < 0.45) continue
      if (text) paragraphs.push(tall > bodyH * 1.35 && text.length < 140 ? { t: text, h: true } : { t: text })
    }
  }
  return { words, paragraphs, chars: paragraphs.reduce((n, p) => n + p.t.length, 0) }
}

/** 한 쪽을 읽되 너무 오래 걸리면(엔진이 복잡한 그림 쪽에서 멈추는 일이 있다) 엔진을 끄고 포기한다.
 *  돌려주는 값: 읽은 결과 · 'timeout'(시간 초과, 엔진은 다음 쪽에서 새로 켜진다) · 'cancel'(사용자가 취소) */
export async function recognizeImageLimited(
  image: Blob,
  status: (s: string, p: number) => void,
  token: { cancelled: boolean },
  ms = 120_000,
): Promise<OcrResult | 'timeout' | 'cancel'> {
  let timer = 0
  let poll = 0
  const guard = new Promise<'timeout' | 'cancel'>((resolve) => {
    timer = window.setTimeout(() => resolve('timeout'), ms)
    poll = window.setInterval(() => {
      if (token.cancelled) resolve('cancel')
    }, 500)
  })
  const work = recognizeImage(image, status)
  work.catch(() => undefined) // 포기한 뒤에 늦게 나는 오류는 무시
  try {
    const r = await Promise.race([work, guard])
    if (r === 'timeout' || r === 'cancel') await disposeOcr()
    return r
  } finally {
    window.clearTimeout(timer)
    window.clearInterval(poll)
  }
}

/** 사진 방향을 가릴 때 쓰는 점수: 똑똑히 읽힌 영어 단어(영문자 3자 이상, 확신 60 이상)의 개수. 똑바른 방향일수록 높다. */
export async function scoreImage(image: Blob): Promise<number> {
  onStatus = null
  const worker = await getWorker()
  const { data } = await worker.recognize(image, {}, { text: false, blocks: true, hocr: false, tsv: false })
  const blocks = ((data as unknown as { blocks?: TessBlock[] }).blocks ?? []) as TessBlock[]
  let n = 0
  for (const b of blocks) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) if (w.confidence >= 60 && /^[A-Za-z][a-z]{2,}[.,;:!?]?$/.test(w.text.trim())) n++
  return n
}

/** 작업자를 끄고 메모리를 돌려준다(책 만들기가 끝났을 때) */
export async function disposeOcr(): Promise<void> {
  const p = workerP
  workerP = null
  onStatus = null
  if (p) {
    try {
      await (await p).terminate()
    } catch {
      /* 무시 */
    }
  }
}
