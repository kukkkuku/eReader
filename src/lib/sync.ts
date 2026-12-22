// 여러 기기에서 같은 데이터를 쓰게 하는 동기화(구글 드라이브 앱 전용 폴더).
// 방식: 항목(책 · 단어 · 메모 · 폴더)마다 「마지막으로 고친 시각(rev)」이 더 늦은 쪽을 따른다. 지운 것은 「지움 기록」으로 다른 기기에도 전달한다.
// 드라이브 파일: core.json(책 정보 · 폴더 · 지움 기록) · words.json · notes.json · answers.json(AI 답) · 책마다 t-<id>.json(본문) · (선택) f-<id>.pdf · i-<id>.bin(사진 원본)
// 동기화하지 않는 것: Gemini 키 · 모델 이름 · 글자 크기 등 이 기기 설정.
import { AuthError, Drive, type DriveFile } from './gdrive'
import { ensureToken } from './googleAuth'
import { ANSWERS_EVENT, allAnswers, allBooks, allFolders, allNotes, allWords, getFile, getImages, getText, hasFile, hasImages, hasText, rawDelete, rawPutBook, rawPutAnswer, rawPutFolder, rawPutNote, rawPutWord, readTombs, saveFile, saveImages, writeTombs, type Tombs } from './db'
import type { AiAnswer, BookMeta, Folder, ImagePage, Note, Paragraph, WordRecord } from './types'

export interface SyncResult {
  at: number
  pulled: { books: number; words: number; notes: number; folders: number; answers?: number }
  pushed: { books: number; words: number; notes: number; folders: number; answers?: number }
  removed: number
  warnings: string[]
}
export interface SyncState {
  /** 이 기기에서 동기화를 쓰기로 했는지(로그인한 적이 있는지) */
  enabled: boolean
  auto: boolean
  withFiles: boolean
  email: string
  lastAt: number
  last?: SyncResult
}

const STATE_KEY = 'er-sync-state'
export function getSyncState(): SyncState {
  try {
    const v = JSON.parse(localStorage.getItem(STATE_KEY) || '{}') as Partial<SyncState>
    return { enabled: !!v.enabled, auto: v.auto !== false, withFiles: !!v.withFiles, email: v.email ?? '', lastAt: v.lastAt ?? 0, last: v.last }
  } catch {
    return { enabled: false, auto: true, withFiles: false, email: '', lastAt: 0 }
  }
}
export function setSyncState(p: Partial<SyncState>): SyncState {
  const next = { ...getSyncState(), ...p }
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(next))
  } catch {
    /* 무시 */
  }
  return next
}

// ---- 합치기(순수 함수) --------------------------------------------------------------------------------
type Versioned = { rev?: number; updatedAt?: number; savedAt?: number; createdAt?: number }
export const revOf = (x: Versioned): number => x.rev ?? x.updatedAt ?? x.savedAt ?? x.createdAt ?? 0

/** 키 순서와 상관없이 같은 내용이면 같은 글자가 되게(바뀐 게 있을 때만 올리려고 비교용) */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

export interface MergeOut<T> {
  merged: Record<string, T>
  /** 합친 결과로 이 기기에 새로 쓰거나 덮어써야 하는 것(다른 기기 것이 이긴 경우) */
  intoLocal: string[]
  /** 지움 기록 때문에 이 기기에서 지워야 하는 것 */
  deleteLocal: string[]
}

/** 같은 종류의 항목을 합친다: 더 늦게 고친 쪽이 이기고, 지움 기록이 (그 항목의 마지막 수정보다) 늦으면 지운다. 지운 뒤 다시 고쳐진 항목은 살린다(지움 기록을 없앤다). */
export function mergeMap<T extends Versioned>(kind: string, local: Record<string, T>, remote: Record<string, T>, tomb: Tombs): MergeOut<T> {
  const merged: Record<string, T> = {}
  const intoLocal: string[] = []
  const deleteLocal: string[] = []
  for (const id of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[id]
    const r = remote[id]
    const pick = l && r ? (revOf(r) > revOf(l) ? r : l) : (l ?? r)
    const t = tomb[`${kind}:${id}`]
    if (t !== undefined && t >= revOf(pick)) {
      delete merged[id]
      if (l) deleteLocal.push(id)
      continue
    }
    if (t !== undefined) delete tomb[`${kind}:${id}`] // 지운 뒤에 고쳐졌다 → 살림
    merged[id] = pick
    if (pick === r && r !== l) intoLocal.push(id)
  }
  return { merged, intoLocal, deleteLocal }
}

export function mergeTombs(a: Tombs, b: Tombs): Tombs {
  const out: Tombs = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v)
  return out
}

// ---- 사진 책 묶음(사진 바이트 + 글자 위치)을 파일 하나로 ---------------------------------------------------
export function packImages(pages: ImagePage[]): Blob {
  const header = pages.map((p) => ({ type: p.type, w: p.w, h: p.h, words: p.words, len: p.buf.byteLength }))
  const h = new TextEncoder().encode(JSON.stringify(header))
  const len = new Uint8Array(4)
  new DataView(len.buffer).setUint32(0, h.length)
  return new Blob([len, h, ...pages.map((p) => p.buf)], { type: 'application/octet-stream' })
}
export function unpackImages(buf: ArrayBuffer): ImagePage[] {
  const hl = new DataView(buf).getUint32(0)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))) as { type: string; w: number; h: number; words: ImagePage['words']; len: number }[]
  let off = 4 + hl
  return header.map((p) => {
    const part = buf.slice(off, off + p.len)
    off += p.len
    return { buf: part, type: p.type, w: p.w, h: p.h, words: p.words }
  })
}

// ---- 동기화 본체 ------------------------------------------------------------------------------------------
interface Core {
  v: 1
  books: Record<string, BookMeta>
  folders: Record<string, Folder>
  tomb: Tombs
}
const byId = <T extends { id: string }>(xs: T[]): Record<string, T> => Object.fromEntries(xs.map((x) => [x.id, x]))
const jsonBlob = (v: unknown) => new Blob([JSON.stringify(v)], { type: 'application/json' })

let running = false
export const isSyncing = () => running

export async function runSync(onStep?: (text: string) => void): Promise<SyncResult> {
  const token = await ensureToken()
  if (!token) throw new AuthError('먼저 구글로 로그인해 주세요.')
  if (running) throw new Error('이미 동기화하는 중이에요.')
  running = true
  const step = (t: string) => onStep?.(t)
  try {
    const drive = new Drive(token)
    const opts = getSyncState()
    const warnings: string[] = []
    const res: SyncResult = { at: Date.now(), pulled: { books: 0, words: 0, notes: 0, folders: 0 }, pushed: { books: 0, words: 0, notes: 0, folders: 0 }, removed: 0, warnings }

    step('드라이브 확인 중…')
    const files = await drive.list()
    const idOf = new Map<string, DriveFile>(files.map((f) => [f.name, f]))
    const readJson = async <T,>(name: string, empty: T): Promise<T> => {
      const f = idOf.get(name)
      return f ? await drive.downloadJson<T>(f.id) : empty
    }
    const writeJson = async (name: string, v: unknown) => {
      const id = await drive.upload(name, jsonBlob(v), idOf.get(name)?.id)
      idOf.set(name, { id, name })
    }

    step('다른 기기의 변경 받는 중…')
    const rCore = await readJson<Core>('core.json', { v: 1, books: {}, folders: {}, tomb: {} })
    const rWords = await readJson<{ words: Record<string, WordRecord> }>('words.json', { words: {} })
    const rNotes = await readJson<{ notes: Record<string, Note> }>('notes.json', { notes: {} })
    const rAns = await readJson<{ answers: Record<string, AiAnswer> }>('answers.json', { answers: {} })

    const [lBooks, lFolders, lWords, lNotes, lAns] = await Promise.all([allBooks(), allFolders(), allWords(), allNotes(), allAnswers()])
    const lWordMap = Object.fromEntries(lWords.map((w) => [w.key, w]))
    const tomb = mergeTombs(readTombs(), rCore.tomb ?? {})

    const books = mergeMap<BookMeta>('b', byId(lBooks), rCore.books ?? {}, tomb)
    const folders = mergeMap<Folder>('f', byId(lFolders), rCore.folders ?? {}, tomb)
    const words = mergeMap<WordRecord>('w', lWordMap, rWords.words ?? {}, tomb)
    // 지워진 책의 메모는 함께 사라진다
    const notes = mergeMap<Note>('n', byId(lNotes), rNotes.notes ?? {}, tomb)
    for (const id of Object.keys(notes.merged)) if (!books.merged[notes.merged[id].bookId]) delete notes.merged[id]
    const answers = mergeMap<AiAnswer>('a', byId(lAns), rAns.answers ?? {}, tomb)
    for (const id of Object.keys(answers.merged)) if (!books.merged[answers.merged[id].bookId]) delete answers.merged[id]

    step('이 기기에 반영 중…')
    // 책: 새로 받는 책은 본문까지 받아 온 뒤에 넣는다(받지 못하면 이번에는 건너뜀)
    const skipped = new Set<string>()
    for (const id of books.intoLocal) {
      const meta = books.merged[id]
      const had = lBooks.some((b) => b.id === id)
      let paras: Paragraph[] | undefined
      if (!had || !(await hasText(id))) {
        const tf = idOf.get(`t-${id}.json`)
        if (!tf) {
          skipped.add(id)
          warnings.push(`「${meta.title}」의 본문이 드라이브에 없어 건너뛰었어요.`)
          continue
        }
        paras = await drive.downloadJson<Paragraph[]>(tf.id)
      }
      await rawPutBook(meta, paras)
      res.pulled.books++
    }
    for (const id of books.deleteLocal) {
      await rawDelete('b', id)
      res.removed++
    }
    for (const id of folders.intoLocal) {
      await rawPutFolder(folders.merged[id])
      res.pulled.folders++
    }
    for (const id of folders.deleteLocal) {
      await rawDelete('f', id)
      res.removed++
    }
    for (const id of words.intoLocal) {
      await rawPutWord(words.merged[id])
      res.pulled.words++
    }
    for (const id of words.deleteLocal) {
      await rawDelete('w', id)
      res.removed++
    }
    for (const id of notes.intoLocal) {
      if (skipped.has(notes.merged[id]?.bookId)) continue
      if (notes.merged[id]) {
        await rawPutNote(notes.merged[id])
        res.pulled.notes++
      }
    }
    for (const id of notes.deleteLocal) {
      await rawDelete('n', id)
      res.removed++
    }
    let ansTouched = 0
    for (const id of answers.intoLocal) {
      if (skipped.has(answers.merged[id]?.bookId)) continue
      if (answers.merged[id]) {
        await rawPutAnswer(answers.merged[id])
        ansTouched++
      }
    }
    res.pulled.answers = ansTouched
    for (const id of answers.deleteLocal) {
      await rawDelete('a', id)
      res.removed++
      ansTouched++
    }
    if (ansTouched && typeof window !== 'undefined') window.dispatchEvent(new Event(ANSWERS_EVENT))
    // 책이 지워져 이 기기에 남은 메모 · AI 답 정리는 rawDelete('b')가 함께 한다

    // 합친 결과를 드라이브에 올린다(바뀐 파일만)
    step('드라이브에 올리는 중…')
    for (const k of Object.keys(books.merged)) if (skipped.has(k)) delete books.merged[k]
    const core: Core = { v: 1, books: books.merged, folders: folders.merged, tomb }
    if (canon(core) !== canon({ v: 1, books: rCore.books ?? {}, folders: rCore.folders ?? {}, tomb: rCore.tomb ?? {} })) {
      await writeJson('core.json', core)
      res.pushed.books = Object.keys(books.merged).filter((id) => canon(books.merged[id]) !== canon((rCore.books ?? {})[id])).length
      res.pushed.folders = Object.keys(folders.merged).filter((id) => canon(folders.merged[id]) !== canon((rCore.folders ?? {})[id])).length
    }
    if (canon(words.merged) !== canon(rWords.words ?? {})) {
      await writeJson('words.json', { words: words.merged })
      res.pushed.words = Object.keys(words.merged).filter((k) => canon(words.merged[k]) !== canon((rWords.words ?? {})[k])).length
    }
    if (canon(notes.merged) !== canon(rNotes.notes ?? {})) {
      await writeJson('notes.json', { notes: notes.merged })
      res.pushed.notes = Object.keys(notes.merged).filter((k) => canon(notes.merged[k]) !== canon((rNotes.notes ?? {})[k])).length
    }
    if (canon(answers.merged) !== canon(rAns.answers ?? {})) {
      await writeJson('answers.json', { answers: answers.merged })
      res.pushed.answers = Object.keys(answers.merged).filter((k) => canon(answers.merged[k]) !== canon((rAns.answers ?? {})[k])).length
    }
    writeTombs(tomb)

    // 책 본문 · (선택) 원본 파일: 한쪽에만 있는 것을 채운다
    const bookList = Object.entries(books.merged)
    let bi = 0
    for (const [id, meta] of bookList) {
      const of = `${++bi} / ${bookList.length}`
      step(`책 내용 맞추는 중 ${of}`)
      const tName = `t-${id}.json`
      if (!idOf.has(tName) && (await hasText(id))) {
        const paras = await getText(id)
        if (paras) await writeJson(tName, paras)
      }
      if (!opts.withFiles) continue
      if (meta.kind === 'images') {
        const iName = `i-${id}.bin`
        if (!idOf.has(iName) && (await hasImages(id))) {
          const pages = await getImages(id)
          if (pages) {
            step(`「${meta.title}」 사진 올리는 중 ${of}`)
            const nid = await drive.upload(iName, packImages(pages))
            idOf.set(iName, { id: nid, name: iName })
          }
        } else if (idOf.has(iName) && !(await hasImages(id))) {
          step(`「${meta.title}」 사진 받는 중 ${of}`)
          await saveImages(id, unpackImages(await drive.download((idOf.get(iName) as DriveFile).id)))
        }
      } else if (meta.hasFile) {
        const fName = `f-${id}.pdf`
        if (!idOf.has(fName) && (await hasFile(id))) {
          const buf = await getFile(id)
          if (buf) {
            step(`「${meta.title}」 PDF 올리는 중 ${of}`)
            const nid = await drive.upload(fName, new Blob([buf], { type: 'application/pdf' }))
            idOf.set(fName, { id: nid, name: fName })
          }
        } else if (idOf.has(fName) && !(await hasFile(id))) {
          step(`「${meta.title}」 PDF 받는 중 ${of}`)
          await saveFile(id, await drive.download((idOf.get(fName) as DriveFile).id))
        }
      }
    }
    // 지워진 책의 드라이브 파일 정리
    for (const f of files) {
      const m = /^(?:t-|f-|i-)(.+?)\.(?:json|pdf|bin)$/.exec(f.name)
      if (m && tomb[`b:${m[1]}`] !== undefined && !books.merged[m[1]]) await drive.remove(f.id).catch(() => undefined)
    }

    const done = setSyncState({ lastAt: res.at, last: res })
    void done
    window.dispatchEvent(new CustomEvent('er-sync-done', { detail: res }))
    return res
  } finally {
    running = false
  }
}
