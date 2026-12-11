// 인기 무료 도서: Project Gutenberg(저작권이 끝난 고전)의 본문을 가져와 서재에 담는다.
// 목록은 제목 · 저자를 실제 본문 머리말로 확인한 고전 모음이다(순서는 저의 판단, 이용 순위가 아님).
// 본문은 글 추출 서비스(r.jina.ai)를 거쳐 받는다(gutenberg.org가 앱에서 직접 읽기를 허락하지 않으므로).

export type GutenbergBook = {
  id: number
  title: string
  ko: string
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
    res = await fetch('https://r.jina.ai/' + textUrl(id), { signal: ac.signal })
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
