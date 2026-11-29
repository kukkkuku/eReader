import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { BookMeta, Folder, ImagePage, Note, Paragraph, WordRecord } from './types'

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
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  dbp ??= openDB<Schema>('english-reader', 6, {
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
  await Promise.all([tx.objectStore('books').put(meta), tx.objectStore('texts').put(paragraphs, meta.id), tx.done])
}

export async function saveText(id: string, paragraphs: Paragraph[]): Promise<void> {
  await (await db()).put('texts', paragraphs, id)
}

/** 읽던 자리 · 쪽수만 고친다(수정 시각은 건드리지 않는 옵션도 있다) */
export async function patchBook(id: string, patch: Partial<BookMeta>): Promise<void> {
  const d = await db()
  const cur = await d.get('books', id)
  if (!cur) return
  await d.put('books', { ...cur, ...patch })
}

export async function deleteBook(id: string): Promise<void> {
  const d = await db()
  const tx = d.transaction(['books', 'texts', 'files', 'images', 'notes'], 'readwrite')
  const noteKeys = await tx.objectStore('notes').index('bookId').getAllKeys(id)
  await Promise.all([
    ...noteKeys.map((k) => tx.objectStore('notes').delete(k)),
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
  await (await db()).put('words', w)
}

export async function deleteWord(key: string): Promise<void> {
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
  await (await db()).put('folders', f)
}

/** 폴더를 지운다. 그 안의 책은 지우지 않고 「폴더 없음」으로 돌린다. */
export async function deleteFolder(id: string): Promise<void> {
  const d = await db()
  const tx = d.transaction(['folders', 'books'], 'readwrite')
  const books = await tx.objectStore('books').getAll()
  await Promise.all([
    tx.objectStore('folders').delete(id),
    ...books.filter((b) => b.folderId === id).map((b) => tx.objectStore('books').put({ ...b, folderId: undefined })),
    tx.done,
  ])
}

export async function listNotes(bookId: string): Promise<Note[]> {
  const all = await (await db()).getAllFromIndex('notes', 'bookId', bookId)
  return all.sort((a, b) => a.para - b.para || a.start - b.start)
}

export async function putNote(n: Note): Promise<void> {
  await (await db()).put('notes', n)
}

export async function deleteNote(id: string): Promise<void> {
  await (await db()).delete('notes', id)
}
