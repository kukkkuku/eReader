import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { AiAnswer, BookMeta, Folder, ImagePage, Note, Paragraph, WordRecord } from './types'

interface Schema extends DBSchema {
  books: { key: string; value: BookMeta }
  texts: { key: string; value: Paragraph[] }
  words: { key: string; value: WordRecord }
  /** PDF 원본 파일(책 id → 바이트) */
  files: { key: string; value: ArrayBuffer }
  /** 사진 책: 책 id → 쪽(사진 + 단어 위치) 목록 */
  images: { key: string; value: ImagePage[] }
  folders: { key: string; value: Folder }
  notes: { key: string; value: Note; indexes: { bookId: string } }
  answers: { key: string; value: AiAnswer; indexes: { bookId: string } }
}

// ---- 기기 간 동기화를 위한 지움 기록 ------------------------------------------------------------------
// 지운 것을 다른 기기에도 지우려면 「지웠다」는 사실과 시각을 남겨 둬야 한다. 종류 접두어: b 책 · w 단어 · n 메모 · f 폴더 · a AI 답
const TOMB_KEY = 'er-tombstones'
export type Tombs = Record<string, number>
export function readTombs(): Tombs {
  try {
    return JSON.parse(localStorage.getItem(TOMB_KEY) || '{}') as Tombs
  } catch {
    return {}
  }
}
export function writeTombs(t: Tombs): void {
  try {
    localStorage.setItem(TOMB_KEY, JSON.stringify(t))
  } catch {
    /* 저장 못 하면 이번 동기화에서는 지움이 전달되지 않을 수 있다 */
  }
}
function addTomb(kind: 'b' | 'w' | 'n' | 'f' | 'a', id: string): void {
  const t = readTombs()
  t[`${kind}:${id}`] = Date.now()
  writeTombs(t)
}
const stamp = <T extends { rev?: number }>(x: T): T => ({ ...x, rev: Date.now() })

let dbp: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  dbp ??= openDB<Schema>('english-reader', 7, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('books', { keyPath: 'id' })
        d.createObjectStore('texts')
      }
      if (oldVersion < 2) d.createObjectStore('words', { keyPath: 'key' })
      if (oldVersion < 3) d.createObjectStore('files')
      if (oldVersion < 4) d.createObjectStore('images')
      if (oldVersion < 5) d.createObjectStore('folders', { keyPath: 'id' })
      if (oldVersion < 6) d.createObjectStore('notes', { keyPath: 'id' }).createIndex('bookId', 'bookId')
      // 7: AI 답(새 칸만 더한다. 있던 책 · 단어 · 메모는 그대로)
      if (oldVersion < 7) d.createObjectStore('answers', { keyPath: 'id' }).createIndex('bookId', 'bookId')
    },
  })
  return dbp
}

export async function listBooks(): Promise<BookMeta[]> {
  const all = await (await db()).getAll('books')
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getBook(id: string): Promise<BookMeta | undefined> {
  return (await db()).get('books', id)
}

export async function getText(id: string): Promise<Paragraph[] | undefined> {
  return (await db()).get('texts', id)
}

export async function saveBook(meta: BookMeta, paragraphs: Paragraph[]): Promise<void> {
  const d = await db()
  const tx = d.transaction(['books', 'texts'], 'readwrite')
  await Promise.all([tx.objectStore('books').put(stamp(meta)), tx.objectStore('texts').put(paragraphs, meta.id), tx.done])
}

export async function saveText(id: string, paragraphs: Paragraph[]): Promise<void> {
  await (await db()).put('texts', paragraphs, id)
}

/** 읽던 자리 · 쪽수만 고친다(수정 시각은 건드리지 않는 옵션도 있다) */
export async function patchBook(id: string, patch: Partial<BookMeta>): Promise<void> {
  const d = await db()
  const cur = await d.get('books', id)
  if (!cur) return
  await d.put('books', stamp({ ...cur, ...patch }))
}

export async function deleteBook(id: string): Promise<void> {
  addTomb('b', id)
  const d = await db()
  const tx = d.transaction(['books', 'texts', 'files', 'images', 'notes', 'answers'], 'readwrite')
  const noteKeys = await tx.objectStore('notes').index('bookId').getAllKeys(id)
  const ansKeys = await tx.objectStore('answers').index('bookId').getAllKeys(id)
  await Promise.all([
    ...noteKeys.map((k) => tx.objectStore('notes').delete(k)),
    ...ansKeys.map((k) => tx.objectStore('answers').delete(k)),
    tx.objectStore('books').delete(id),
    tx.objectStore('texts').delete(id),
    tx.objectStore('files').delete(id),
    tx.objectStore('images').delete(id),
    tx.done,
  ])
}

export async function saveFile(id: string, data: ArrayBuffer): Promise<void> {
  await (await db()).put('files', data, id)
}

export async function saveImages(id: string, pages: ImagePage[]): Promise<void> {
  await (await db()).put('images', pages, id)
}

export async function getImages(id: string): Promise<ImagePage[] | undefined> {
  return (await db()).get('images', id)
}

export async function getFile(id: string): Promise<ArrayBuffer | undefined> {
  return (await db()).get('files', id)
}

export async function listWords(): Promise<WordRecord[]> {
  const all = await (await db()).getAll('words')
  return all.sort((a, b) => b.savedAt - a.savedAt)
}

export async function getWordRecord(key: string): Promise<WordRecord | undefined> {
  return (await db()).get('words', key)
}

export async function putWord(w: WordRecord): Promise<void> {
  await (await db()).put('words', stamp(w))
}

export async function deleteWord(key: string): Promise<void> {
  addTomb('w', key)
  await (await db()).delete('words', key)
}

export async function countWords(): Promise<number> {
  return (await db()).count('words')
}

export async function listFolders(): Promise<Folder[]> {
  const all = await (await db()).getAll('folders')
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

export async function putFolder(f: Folder): Promise<void> {
  await (await db()).put('folders', stamp(f))
}

/** 폴더를 지운다. 그 안의 책은 지우지 않고 「폴더 없음」으로 돌린다. */
export async function deleteFolder(id: string): Promise<void> {
  addTomb('f', id)
  const d = await db()
  const tx = d.transaction(['folders', 'books'], 'readwrite')
  const books = await tx.objectStore('books').getAll()
  await Promise.all([
    tx.objectStore('folders').delete(id),
    ...books.filter((b) => b.folderId === id).map((b) => tx.objectStore('books').put(stamp({ ...b, folderId: undefined }))),
    tx.done,
  ])
}

export async function listNotes(bookId: string): Promise<Note[]> {
  const all = await (await db()).getAllFromIndex('notes', 'bookId', bookId)
  return all.sort((a, b) => a.para - b.para || a.start - b.start)
}

export async function putNote(n: Note): Promise<void> {
  await (await db()).put('notes', stamp(n))
}

export async function deleteNote(id: string): Promise<void> {
  addTomb('n', id)
  await (await db()).delete('notes', id)
}

// ---- AI 답 ------------------------------------------------------------------------------------------------
/** AI 답이 바뀌면 열려 있는 화면(읽기 화면의 표시 · 모아보기)이 다시 읽게 알린다 */
export const ANSWERS_EVENT = 'er-answers-changed'
const answersChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ANSWERS_EVENT))
}
export async function listAnswers(bookId: string): Promise<AiAnswer[]> {
  const all = await (await db()).getAllFromIndex('answers', 'bookId', bookId)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}
export async function putAnswer(a: AiAnswer): Promise<void> {
  await (await db()).put('answers', stamp(a))
  answersChanged()
}
export async function deleteAnswer(id: string): Promise<void> {
  addTomb('a', id)
  await (await db()).delete('answers', id)
  answersChanged()
}

// ---- 기기 간 동기화가 쓰는 원시 함수(고친 시각을 새로 찍지 않고, 지움 기록도 남기지 않는다) ------------------
export async function allBooks(): Promise<BookMeta[]> {
  return (await db()).getAll('books')
}
export async function allWords(): Promise<WordRecord[]> {
  return (await db()).getAll('words')
}
export async function allFolders(): Promise<Folder[]> {
  return (await db()).getAll('folders')
}
export async function allNotes(): Promise<Note[]> {
  return (await db()).getAll('notes')
}
export async function allAnswers(): Promise<AiAnswer[]> {
  return (await db()).getAll('answers')
}
export async function hasText(id: string): Promise<boolean> {
  return !!(await (await db()).getKey('texts', id))
}
export async function hasFile(id: string): Promise<boolean> {
  return !!(await (await db()).getKey('files', id))
}
export async function hasImages(id: string): Promise<boolean> {
  return !!(await (await db()).getKey('images', id))
}
export async function rawPutBook(meta: BookMeta, paragraphs?: Paragraph[]): Promise<void> {
  const d = await db()
  const tx = d.transaction(['books', 'texts'], 'readwrite')
  await Promise.all([tx.objectStore('books').put(meta), paragraphs ? tx.objectStore('texts').put(paragraphs, meta.id) : Promise.resolve(), tx.done])
}
export async function rawPutWord(w: WordRecord): Promise<void> {
  await (await db()).put('words', w)
}
export async function rawPutFolder(f: Folder): Promise<void> {
  await (await db()).put('folders', f)
}
export async function rawPutNote(n: Note): Promise<void> {
  await (await db()).put('notes', n)
}
export async function rawPutAnswer(a: AiAnswer): Promise<void> {
  await (await db()).put('answers', a)
}
export async function rawDelete(kind: 'b' | 'w' | 'n' | 'f' | 'a', id: string): Promise<void> {
  const d = await db()
  if (kind === 'w') return d.delete('words', id)
  if (kind === 'n') return d.delete('notes', id)
  if (kind === 'a') return d.delete('answers', id)
  if (kind === 'f') return d.delete('folders', id)
  const tx = d.transaction(['books', 'texts', 'files', 'images', 'notes', 'answers'], 'readwrite')
  const noteKeys = await tx.objectStore('notes').index('bookId').getAllKeys(id)
  const ansKeys = await tx.objectStore('answers').index('bookId').getAllKeys(id)
  await Promise.all([...noteKeys.map((k) => tx.objectStore('notes').delete(k)), ...ansKeys.map((k) => tx.objectStore('answers').delete(k)), tx.objectStore('books').delete(id), tx.objectStore('texts').delete(id), tx.objectStore('files').delete(id), tx.objectStore('images').delete(id), tx.done])
}
