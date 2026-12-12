// 인기 무료 도서: Project Gutenberg(저작권이 끝난 고전)의 본문을 가져와 서재에 담는다.
// 목록은 제목 · 저자를 실제 본문 머리말로 확인한 고전 모음이다(순서는 저의 판단, 이용 순위가 아님).
// 본문은 글 추출 서비스(r.jina.ai)를 거쳐 받는다(아이폰 앱에서는 앱이 gutenberg.org에서 직접 받는다)(gutenberg.org가 앱에서 직접 읽기를 허락하지 않으므로).

import { isNative, nativeFetch } from './nativeBridge'

export type GutenbergBook = {
  id: number
  title: string
  /** 한글 제목(고정 목록의 책만) */
  ko?: string
  author: string
  /** 비교적 쉬운 영어 · 짧은 책(저의 판단) */
  easy?: boolean
}

export const GUTENBERG_BOOKS: GutenbergBook[] = [
  { id: 1342, title: 'Pride and Prejudice', ko: '오만과 편견', author: 'Jane Austen' },
  { id: 11, title: "Alice's Adventures in Wonderland", ko: '이상한 나라의 앨리스', author: 'Lewis Carroll', easy: true },
  { id: 84, title: 'Frankenstein', ko: '프랑켄슈타인', author: 'Mary Shelley' },
  { id: 1661, title: 'The Adventures of Sherlock Holmes', ko: '셜록 홈즈의 모험', author: 'Arthur Conan Doyle' },
  { id: 345, title: 'Dracula', ko: '드라큘라', author: 'Bram Stoker' },
  { id: 2701, title: 'Moby Dick', ko: '모비 딕', author: 'Herman Melville' },
  { id: 174, title: 'The Picture of Dorian Gray', ko: '도리언 그레이의 초상', author: 'Oscar Wilde' },
  { id: 1727, title: 'The Odyssey', ko: '오디세이', author: 'Homer' },
  { id: 64317, title: 'The Great Gatsby', ko: '위대한 개츠비', author: 'F. Scott Fitzgerald' },
  { id: 1260, title: 'Jane Eyre', ko: '제인 에어', author: 'Charlotte Brontë' },
  { id: 55, title: 'The Wonderful Wizard of Oz', ko: '오즈의 마법사', author: 'L. Frank Baum', easy: true },
  { id: 16, title: 'Peter Pan', ko: '피터 팬', author: 'J. M. Barrie', easy: true },
  { id: 35, title: 'The Time Machine', ko: '타임머신', author: 'H. G. Wells', easy: true },
  { id: 215, title: 'The Call of the Wild', ko: '야성의 부름', author: 'Jack London', easy: true },
  { id: 43, title: 'Strange Case of Dr Jekyll and Mr Hyde', ko: '지킬 박사와 하이드', author: 'Robert Louis Stevenson' },
  { id: 1952, title: 'The Yellow Wallpaper', ko: '노란 벽지', author: 'Charlotte Perkins Gilman' },
  { id: 45, title: 'Anne of Green Gables', ko: '빨강 머리 앤', author: 'L. M. Montgomery', easy: true },
  { id: 74, title: 'The Adventures of Tom Sawyer', ko: '톰 소여의 모험', author: 'Mark Twain' },
  { id: 76, title: 'Adventures of Huckleberry Finn', ko: '허클베리 핀의 모험', author: 'Mark Twain' },
  { id: 120, title: 'Treasure Island', ko: '보물섬', author: 'Robert Louis Stevenson' },
  { id: 244, title: 'A Study in Scarlet', ko: '주홍색 연구', author: 'Arthur Conan Doyle' },
  { id: 36, title: 'The War of the Worlds', ko: '우주 전쟁', author: 'H. G. Wells' },
  { id: 98, title: 'A Tale of Two Cities', ko: '두 도시 이야기', author: 'Charles Dickens' },
  { id: 1400, title: 'Great Expectations', ko: '위대한 유산', author: 'Charles Dickens' },
  { id: 730, title: 'Oliver Twist', ko: '올리버 트위스트', author: 'Charles Dickens' },
  { id: 158, title: 'Emma', ko: '에마', author: 'Jane Austen' },
  { id: 161, title: 'Sense and Sensibility', ko: '이성과 감성', author: 'Jane Austen' },
  { id: 514, title: 'Little Women', ko: '작은 아씨들', author: 'Louisa May Alcott' },
  { id: 521, title: 'Robinson Crusoe', ko: '로빈슨 크루소', author: 'Daniel Defoe' },
  { id: 1184, title: 'The Count of Monte Cristo', ko: '몽테크리스토 백작', author: 'Alexandre Dumas' },
  { id: 2554, title: 'Crime and Punishment', ko: '죄와 벌', author: 'Fyodor Dostoyevsky' },
  { id: 1232, title: 'The Prince', ko: '군주론', author: 'Niccolò Machiavelli' },
  { id: 205, title: 'Walden', ko: '월든', author: 'Henry David Thoreau' },
  { id: 2814, title: 'Dubliners', ko: '더블린 사람들', author: 'James Joyce' },
]

export const gutenbergCover = (id: number) => `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`
export const gutenbergPage = (id: number) => `https://www.gutenberg.org/ebooks/${id}`
const textUrl = (id: number) => `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`

export class GutenbergError extends Error {}

/** 긴 책(수백 KB)이라 여유 있게 기다린다 */
const TIMEOUT_MS = 90_000

/**
 * Project Gutenberg 본문 → 읽기 좋은 글.
 * 앞의 이용 안내와 뒤의 라이선스 문구를 떼고, 삽화 표시 · 밑줄(기울임) 기호를 지운다.
 * 줄바꿈은 그대로 둔다(문단 나누기는 createTextBook이 빈 줄 기준으로 한다).
 */
export function cleanGutenberg(raw: string): string {
  let t = raw.replace(/\r\n?/g, '\n')
  // 글 추출 서비스가 붙인 머리말
  const mc = t.indexOf('Markdown Content:')
  if (mc >= 0 && mc < 800) t = t.slice(mc + 'Markdown Content:'.length)
  const start = /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*[^\n]*\n/i.exec(t)
  if (start) t = t.slice(start.index + start[0].length)
  const end = /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i.exec(t)
  if (end) t = t.slice(0, end.index)
  t = t
    .replace(/\[Illustration[^\]]*\]/gi, '')
    .replace(/\[Footnote[^\]]*\]/gi, '')
    .replace(/(^|[^\w])_([^_\n]+?)_(?=[^\w]|$)/g, '$1$2')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return t
}

/** 본문을 받아 정리한 글을 돌려준다. 실패는 쉬운 말의 GutenbergError */
export async function fetchGutenbergText(id: number, signal?: AbortSignal): Promise<string> {
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, TIMEOUT_MS)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  let res: Response
  try {
    if (isNative()) {
      const r = await nativeFetch(textUrl(id), 'raw', ac.signal, TIMEOUT_MS / 1000)
      res = new Response(r.body, { status: r.status === -1 ? 408 : r.status || 599 })
    } else res = await fetch('https://r.jina.ai/' + textUrl(id), { signal: ac.signal })
  } catch (e) {
    if (timedOut) throw new GutenbergError('책이 커서 시간이 오래 걸려요. 잠시 뒤에 다시 해 보세요.')
    if ((e as Error).name === 'AbortError') throw e
    throw new GutenbergError('글 추출 서비스에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  if (res.status === 429) throw new GutenbergError('무료 요청 한도를 넘었어요. 1분쯤 뒤에 다시 해 보세요.')
  if (!res.ok) throw new GutenbergError(`책을 가져오지 못했어요(${res.status}). 잠시 뒤에 다시 해 보세요.`)
  const text = cleanGutenberg(await res.text())
  if (text.length < 3000) throw new GutenbergError('책 본문을 찾지 못했어요. 잠시 뒤에 다시 해 보세요.')
  return text
}

// ───────── 인기 순위 · 검색 (Gutenberg 검색 화면을 글 추출 서비스로 읽는다) ─────────

export type GutenbergPage = { items: GutenbergBook[]; more: boolean }

const PAGE = 25
const CACHE_KEY = 'er-gb-cache'
const CACHE_MS = 24 * 3600 * 1000
type CacheMap = Record<string, { t: number; page: GutenbergPage }>

const readCache = (): CacheMap => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as CacheMap
  } catch {
    return {}
  }
}
const writeCache = (key: string, page: GutenbergPage) => {
  try {
    const c = readCache()
    c[key] = { t: Date.now(), page }
    const keys = Object.keys(c).sort((a, b) => c[b].t - c[a].t)
    for (const k of keys.slice(24)) delete c[k]
    localStorage.setItem(CACHE_KEY, JSON.stringify(c))
  } catch {
    /* 저장 못 해도 이번엔 보여 줌 */
  }
}

/** 고정 목록에만 있는 한글 제목 · 쉬운 편 표시를 붙인다 */
const known = (id: number) => GUTENBERG_BOOKS.find((b) => b.id === id)

/** 검색 결과 HTML → 책 목록. 형식이 달라져 한 권도 못 읽으면 null */
export function parseGutenbergResults(html: string): GutenbergPage | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const items: GutenbergBook[] = []
  doc.querySelectorAll('li.booklink').forEach((li) => {
    const href = li.querySelector('a.link')?.getAttribute('href') ?? ''
    const m = /\/ebooks\/(\d+)/.exec(href)
    const title = li.querySelector('.title')?.textContent?.trim()
    if (!m || !title) return
    const id = Number(m[1])
    const author = li.querySelector('.subtitle')?.textContent?.trim() ?? ''
    const k = known(id)
    items.push({ id, title, author, ko: k?.ko, easy: k?.easy })
  })
  if (items.length === 0) return /booklink|Displaying results|No books found|did not match/i.test(html) ? { items: [], more: false } : null
  const more = !!doc.querySelector('a[title^="Go to the next page"]') && items.length >= PAGE
  return { items, more }
}

/** 영어 책을 다운로드 많은 순으로 25권씩. query가 있으면 검색(제목 · 저자, 영어로) */
export async function fetchGutenbergPage(query: string, start = 1, signal?: AbortSignal): Promise<GutenbergPage> {
  const q = query.trim().replace(/\s+/g, ' ')
  const key = `${q.toLowerCase()}|${start}`
  const hit = readCache()[key]
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.page
  const search = encodeURIComponent(q ? `${q} l.en` : 'l.en').replace(/%20/g, '+')
  const url = `https://www.gutenberg.org/ebooks/search/?query=${search}&sort_order=downloads${start > 1 ? `&start_index=${start}` : ''}`
  const ac = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    ac.abort()
  }, 40_000)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort)
  let res: Response
  try {
    if (isNative()) {
      const r = await nativeFetch(url, 'raw', ac.signal, 40)
      res = new Response(r.body, { status: r.status === -1 ? 408 : r.status || 599 })
    } else res = await fetch('https://r.jina.ai/' + url, { signal: ac.signal, headers: { 'X-Return-Format': 'html' } })
  } catch (e) {
    if (timedOut) throw new GutenbergError('목록을 가져오는 데 시간이 오래 걸려요. 잠시 뒤에 다시 해 보세요.')
    if ((e as Error).name === 'AbortError') throw e
    throw new GutenbergError('글 추출 서비스에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.')
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
  if (res.status === 429) throw new GutenbergError('무료 요청 한도를 넘었어요. 1분쯤 뒤에 다시 해 보세요.')
  if (!res.ok) throw new GutenbergError(`목록을 가져오지 못했어요(${res.status}).`)
  const page = parseGutenbergResults(await res.text())
  if (!page) throw new GutenbergError('목록 모양을 읽지 못했어요. 사이트가 바뀌었을 수 있어요.')
  writeCache(key, page)
  return page
}
