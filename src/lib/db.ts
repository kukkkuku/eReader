import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { BookMeta, Paragraph } from './types'

interface Schema extends DBSchema {
  books: { key: string; value: BookMeta }
  texts: { key: string; value: Paragraph[] }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  dbp ??= openDB<Schema>('english-reader', 1, {
    upgrade(d) {
      d.createObjectStore('books', { keyPath: 'id' })
      d.createObjectStore('texts')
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

/** 읽던 자리 · 쪽수만 고친다(수정 시각은 건드리지 않는 옵션도 있다) */
export async function patchBook(id: string, patch: Partial<BookMeta>): Promise<void> {
  const d = await db()
  const cur = await d.get('books', id)
  if (!cur) return
  await d.put('books', { ...cur, ...patch })
}

export async function deleteBook(id: string): Promise<void> {
  const d = await db()
  const tx = d.transaction(['books', 'texts'], 'readwrite')
  await Promise.all([tx.objectStore('books').delete(id), tx.objectStore('texts').delete(id), tx.done])
}
