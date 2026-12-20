// 사진 · 붙여넣은 글로 책 만들기
import { sourceNameOf } from './article'
import { cleanTranscript, looksLikeTranscript } from './ted'
import { fetchArticleThumb } from './articleThumb'
import { patchBook, saveBook, saveImages } from './db'
import { makeThumb, prepareImage } from './images'
import { disposeOcr, recognizeImageLimited } from './ocr'
import type { ImagePage, Paragraph } from './types'
import { estimatePages, newId } from './util'

export interface BuildProgress {
  /** 지금 처리 중인 사진(1부터)과 전체 장수 */
  i: number
  n: number
  /** 엔진이 알려 주는 단계(Tesseract) */
  status: string
  /** 그 단계의 진행률 0~1 */
  p: number
}

export class Cancelled extends Error {}

const STATUS_KO: Record<string, string> = {
  'loading tesseract core': '글자 읽는 엔진 불러오는 중',
  'initializing tesseract': '엔진 준비 중',
  'loading language traineddata': '영어 학습 데이터 불러오는 중(처음 한 번만, 이후엔 저장돼요)',
  'loading language traineddata (from cache)': '영어 학습 데이터 불러오는 중',
  'initializing api': '준비 중',
  'recognizing text': '글자 읽는 중',
  'checking orientation': '쪽이 어느 방향으로 찍혔는지 확인하는 중',
  'rendering pdf': 'PDF 쪽을 사진으로 만드는 중',
}
export const statusKo = (s: string) => STATUS_KO[s] ?? '처리 중'

export function defaultImageTitle(): string {
  const d = new Date()
  return `사진 책 ${d.getMonth() + 1}월 ${d.getDate()}일`
}

/** 사진 여러 장 → 글자 읽기 → 책 저장. 취소하려면 token.cancelled = true. */
export async function createImageBook(
  images: Blob[],
  title: string,
  onProgress: (p: BuildProgress) => void,
  token: { cancelled: boolean },
): Promise<string> {
  const pages: ImagePage[] = []
  const paragraphs: Paragraph[] = []
  let chars = 0
  let firstBlob: Blob | null = null
  try {
    for (let i = 0; i < images.length; i++) {
      if (token.cancelled) throw new Cancelled()
      onProgress({ i: i + 1, n: images.length, status: 'preparing', p: 0 })
      const prep = await prepareImage(images[i])
      if (token.cancelled) throw new Cancelled()
      const tick = (status: string, p: number) => onProgress({ i: i + 1, n: images.length, status, p })
      let r = await recognizeImageLimited(prep.blob, tick, token)
      if (r === 'cancel' || token.cancelled) throw new Cancelled()
      if (r === 'timeout') {
        // 엔진이 이 쪽에서 멈췄다: 더 작게 줄여 한 번만 다시 시도하고, 그래도 안 되면 이 쪽은 글자 없이 사진만 담고 넘어간다
        console.warn(`${i + 1}번째 쪽 글자 읽기가 오래 걸려 작은 크기로 다시 시도해요`)
        const small = await prepareImage(images[i], 1500)
        r = await recognizeImageLimited(small.blob, tick, token, 90_000)
        if (r === 'cancel' || token.cancelled) throw new Cancelled()
        if (r === 'timeout') {
          console.warn(`${i + 1}번째 쪽은 글자를 읽지 못해 건너뛰어요`)
          r = { words: [], paragraphs: [], chars: 0 }
        } else {
          // 줄인 사진으로 읽은 글자 위치를 저장하는 큰 사진 크기에 맞춘다
          const k = prep.w / small.w
          r = { ...r, words: r.words.map((w) => ({ ...w, x0: w.x0 * k, y0: w.y0 * k, x1: w.x1 * k, y1: w.y1 * k, lh: (w.lh ?? 0) * k })) }
        }
      }
      const res = r
      pages.push({ buf: await prep.blob.arrayBuffer(), type: 'image/jpeg', w: prep.w, h: prep.h, words: res.words })
      paragraphs.push(...res.paragraphs)
      chars += res.chars
      firstBlob ??= prep.blob
    }
  } catch (e) {
    if (token.cancelled) throw new Cancelled()
    throw e
  } finally {
    await disposeOcr() // 엔진이 쓰던 메모리를 돌려준다
  }
  if (chars < Math.max(30, images.length * 20)) {
    throw new Error('글자를 거의 읽지 못했어요. 글자가 또렷하게 나오게 밝은 곳에서 똑바로 찍은 사진인지 확인해 주세요.')
  }
  const now = Date.now()
  const id = newId()
  await saveImages(id, pages)
  await saveBook(
    {
      id,
      title: title.trim() || defaultImageTitle(),
      cover: firstBlob ? await makeThumb(firstBlob) : undefined,
      createdAt: now,
      updatedAt: now,
      chars,
      pageCount: estimatePages(chars),
      pageCountExact: false,
      lastPage: 0,
      lastPara: 0,
      kind: 'images',
      hasFile: false,
      mode: 'orig',
      pdfPage: 0,
      pdfPages: pages.length,
    },
    paragraphs,
  )
  return id
}

/** 붙여넣은 글 → 책(원본 사진이 없으니 재배열 보기만) */
export async function createTextBook(title: string, text: string, opts: { url?: string; imageUrl?: string; folderId?: string; videoUrl?: string; cues?: [number, string][] } = {}): Promise<string> {
  const paragraphs: Paragraph[] = (looksLikeTranscript(text) ? cleanTranscript(text) : text)
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((t) => ({ t }))
  const chars = paragraphs.reduce((n, p) => n + p.t.length, 0)
  if (chars < 10) throw new Error('붙여넣은 글이 너무 짧아요.')
  const now = Date.now()
  const id = newId()
  const auto = paragraphs[0].t.slice(0, 30).trim()
  await saveBook(
    {
      id,
      title: title.trim() || auto || '붙여넣은 글',
      createdAt: now,
      updatedAt: now,
      chars,
      pageCount: estimatePages(chars),
      pageCountExact: false,
      lastPage: 0,
      lastPara: 0,
      kind: 'text',
      hasFile: false,
      mode: 'reflow',
      folderId: opts.folderId,
      articleUrl: opts.url,
      sourceName: sourceNameOf(opts.url),
      thumbUrl: opts.imageUrl,
      videoUrl: opts.videoUrl,
      cues: opts.videoUrl ? opts.cues : undefined,
    },
    paragraphs,
  )
  // 대표 이미지는 책을 만든 뒤 뒤에서 작은 표지로 바꿔 저장한다(느린 이미지가 책 만들기를 막지 않게)
  if (opts.imageUrl) {
    void fetchArticleThumb(opts.imageUrl)
      .then((cover) => (cover ? patchBook(id, { cover }) : undefined))
      .catch(() => undefined)
  }
  return id
}
