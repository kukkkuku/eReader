import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Check, ChevronLeft, Folder as FolderIcon, FolderInput, FolderPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { deleteBook, deleteFolder, listBooks, listFolders, patchBook, putFolder } from '../lib/db'
import type { BookMeta, Folder } from '../lib/types'
import AddBookDialog from './AddBookDialog'
import BookCover from './BookCover'

// 서재는 2단계: 첫 화면 = 폴더 아이콘들 + 폴더에 넣지 않은 책, 폴더를 열면 그 안의 책.
// 열어 둔 폴더는 주소(#/folder/<id>)에 기억해, 읽기 화면에서 돌아와도 같은 폴더가 열린다.
const folderFromHash = (): string | null => {
  const m = location.hash.match(/^#\/folder\/(.+)$/)
  return m ? decodeURIComponent(m[1]) : null
}
const setHashFolder = (id: string | null) => history.replaceState(null, '', id ? `#/folder/${encodeURIComponent(id)}` : location.pathname + location.search)

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [openId, setOpenId] = useState<string | null>(folderFromHash)
  const [adding, setAdding] = useState(false)
  // 폴더 이름 창: 새로 만들기 · 이름 바꾸기 · 책을 옮기면서 새로 만들기(moveBook)
  const [naming, setNaming] = useState<{ folder?: Folder; moveBook?: string } | null>(null)
  const [moving, setMoving] = useState<BookMeta | null>(null)

  const reload = useCallback(() => {
    void Promise.all([listBooks(), listFolders()]).then(([b, f]) => {
      setBooks(b)
      setFolders(f)
      // 지워졌거나 없는 폴더가 열려 있으면 첫 화면으로
      setOpenId((cur) => {
        if (cur && !f.some((x) => x.id === cur)) {
          setHashFolder(null)
          return null
        }
        return cur
      })
    })
  }, [])
  useEffect(reload, [reload])

  const enter = (id: string | null) => {
    setOpenId(id)
    setHashFolder(id)
    window.scrollTo(0, 0)
  }

  const remove = async (b: BookMeta) => {
    if (!confirm(`「${b.title}」을(를) 서재에서 지울까요?\n읽던 자리도 함께 지워져요.`)) return
    await deleteBook(b.id)
    reload()
  }

  const inFolder = (id: string) => (books ?? []).filter((b) => b.folderId === id)
  const active = folders.find((f) => f.id === openId)
  const loose = (books ?? []).filter((b) => !b.folderId || !folders.some((f) => f.id === b.folderId))
  const shown = active ? inFolder(active.id) : loose

  const saveName = async (name: string) => {
    const t = name.trim()
    if (!t || !naming) return
    if (naming.folder) {
      await putFolder({ ...naming.folder, name: t })
    } else {
      const f: Folder = { id: crypto.randomUUID(), name: t, createdAt: Date.now() }
      await putFolder(f)
      if (naming.moveBook) await patchBook(naming.moveBook, { folderId: f.id })
    }
    setNaming(null)
    setMoving(null)
    reload()
  }

  const removeFolder = async (f: Folder) => {
    const n = inFolder(f.id).length
    if (!confirm(`「${f.name}」 폴더를 지울까요?\n${n ? `안에 있는 책 ${n}권은 지워지지 않고 서재 첫 화면으로 나와요.` : '비어 있는 폴더예요.'}`)) return
    await deleteFolder(f.id)
    enter(null)
    reload()
  }

  const moveTo = async (b: BookMeta, folderId: string | undefined) => {
    await patchBook(b.id, { folderId })
    setMoving(null)
    reload()
  }

  return (
    <div>
      {active ? (
        <header className="mb-4" data-testid="folder-header">
          <button type="button" onClick={() => enter(null)} data-testid="folder-back" className="-ml-2 mb-1 flex items-center rounded-lg px-2 py-1 text-sm font-semibold text-forest active:bg-forest-soft">
            <ChevronLeft size={18} />
            서재
          </button>
          <div className="flex items-center justify-between gap-3">
            <h1 className="flex min-w-0 items-center gap-2 text-3xl font-bold text-forest">
              <FolderIcon size={26} className="flex-none" />
              <span className="truncate">{active.name}</span>
            </h1>
            <button type="button" onClick={() => setAdding(true)} className="flex-none rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark">
              책 추가
            </button>
          </div>
          <div className="mt-2 flex gap-1 text-sm">
            <button type="button" onClick={() => setNaming({ folder: active })} data-testid="folder-rename" className="rounded-lg px-2 py-1 font-semibold text-neutral-600 active:bg-neutral-100">
              <Pencil size={14} className="-mt-0.5 mr-1 inline" />이름 바꾸기
            </button>
            <button type="button" onClick={() => void removeFolder(active)} data-testid="folder-delete" className="rounded-lg px-2 py-1 font-semibold text-red-700 active:bg-red-50">
              <Trash2 size={14} className="-mt-0.5 mr-1 inline" />폴더 지우기
            </button>
          </div>
        </header>
      ) : (
        <header className="mb-4 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-forest">서재</h1>
          <button type="button" onClick={() => setAdding(true)} className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark">
            책 추가
          </button>
        </header>
      )}

      {/* ---------- 첫 화면: 폴더 아이콘 ---------- */}
      {!active && books !== null && (books.length > 0 || folders.length > 0) && (
        <div className="mb-5 grid grid-cols-2 gap-3" data-testid="folder-grid">
          {folders.map((f) => (
            <FolderTile key={f.id} folder={f} items={inFolder(f.id)} onOpen={() => enter(f.id)} />
          ))}
          <button type="button" onClick={() => setNaming({})} data-testid="folder-new" className="relative block w-full text-left">
            <FolderShape dashed />
            <span className="absolute inset-0 flex flex-col items-center justify-center pt-4 text-forest">
              <Plus size={26} />
              <span className="mt-1 text-sm font-bold">새 폴더</span>
            </span>
          </button>
        </div>
      )}
      {!active && folders.length > 0 && loose.length > 0 && <h2 className="mb-2 text-sm font-bold text-neutral-500">폴더에 넣지 않은 책 {loose.length}</h2>}

      {books === null ? null : books.length === 0 && folders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">아직 책이 없어요</p>
          <p className="mt-1 text-sm text-neutral-500">오른쪽 위 「책 추가」로 영어 PDF · 사진 · 붙여넣은 글을 추가해 보세요.
            읽을거리가 없으면 위쪽 「서재」 메뉴의 「무료 PDF」 · 「영어 뉴스」를 둘러보세요.</p>
        </div>
      ) : shown.length === 0 ? (
        active ? (
          <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-10 text-center" data-testid="folder-empty">
            <FolderIcon className="mx-auto mb-3 text-forest" size={32} />
            <p className="font-semibold">이 폴더는 비어 있어요</p>
            <p className="mt-1 text-sm text-neutral-500">
              「책 추가」로 바로 넣거나, 서재 첫 화면에서 책 카드의 폴더 아이콘(<FolderInput size={14} className="-mt-0.5 inline" />)을 눌러 옮겨 담아요.
            </p>
          </div>
        ) : null
      ) : (
        <ul className="space-y-4">
          {shown.map((b) => (
            <li key={b.id} className="flex gap-4 rounded-3xl border border-neutral-200 bg-white p-4" data-testid="book-card" data-kind={b.kind ?? 'pdf'}>
              <BookCover book={b} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1">
                  <h2 className="line-clamp-2 break-words text-lg font-bold leading-snug">{b.title}</h2>
                  <span className="flex flex-none">
                    <button
                      type="button"
                      onClick={() => setMoving(b)}
                      aria-label={`${b.title} 폴더로 이동`}
                      data-testid="move-book"
                      className="rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100"
                    >
                      <FolderInput size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(b)}
                      aria-label={`${b.title} 삭제`}
                      className="rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100"
                    >
                      <Trash2 size={20} />
                    </button>
                  </span>
                </div>
                {b.kind === 'text' && b.sourceName && (
                  <p className="mt-0.5 text-xs text-neutral-500" data-testid="source-name">
                    {b.sourceName}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onOpen(b.id)}
                  className="mt-3 block w-full rounded-2xl bg-forest px-4 pb-2.5 pt-2.5 text-left text-white active:bg-forest-dark"
                >
                  <span className="flex items-center justify-between font-semibold">
                    <span>{(b.mode === 'orig' && b.pdfPages ? (b.pdfPage ?? 0) > 0 : b.lastPage > 0) ? '이어서 읽기' : '읽기 시작'}</span>
                    <span className="text-sm">
                      {b.mode === 'orig' && b.pdfPages
                        ? `${Math.min((b.pdfPage ?? 0) + 1, b.pdfPages)} / ${b.pdfPages}쪽`
                        : `${Math.min(b.lastPage + 1, b.pageCount)} / ${b.pageCountExact ? '' : '약 '}${b.pageCount}쪽`}
                    </span>
                  </span>
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/25">
                    <span
                      className="block h-full bg-white/80"
                      style={{
                        width: `${Math.min(100, (b.mode === 'orig' && b.pdfPages ? ((b.pdfPage ?? 0) + 1) / b.pdfPages : (b.lastPage + 1) / Math.max(1, b.pageCount)) * 100)}%`,
                      }}
                    />
                  </span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <AddBookDialog
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false)
            // 폴더를 열어 둔 채 추가한 책은 그 폴더에 넣는다
            const into = openId ? patchBook(id, { folderId: openId }) : Promise.resolve()
            void into.then(() => {
              reload()
              onOpen(id)
            })
          }}
        />
      )}

      {/* ---------- 폴더로 이동 ---------- */}
      {moving && !naming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setMoving(null)}>
          <div className="max-h-[80%] w-full max-w-sm overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()} data-testid="move-sheet">
            <h2 className="text-lg font-bold">폴더로 이동</h2>
            <p className="mt-0.5 line-clamp-1 text-sm text-neutral-500">{moving.title}</p>
            <ul className="mt-3 space-y-1.5">
              <MoveRow label="폴더 없음(서재 첫 화면)" on={!moving.folderId} onClick={() => void moveTo(moving, undefined)} />
              {folders.map((f) => (
                <MoveRow key={f.id} label={f.name} on={moving.folderId === f.id} onClick={() => void moveTo(moving, f.id)} icon />
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setNaming({ moveBook: moving.id })}
              data-testid="move-new-folder"
              className="mt-3 w-full rounded-xl border border-dashed border-forest/60 py-2.5 text-sm font-semibold text-forest"
            >
              <FolderPlus size={16} className="-mt-0.5 mr-1 inline" />새 폴더 만들어 옮기기
            </button>
            <button type="button" onClick={() => setMoving(null)} className="mt-2 w-full rounded-xl py-2.5 text-sm font-semibold text-neutral-500">
              닫기
            </button>
          </div>
        </div>
      )}

      {naming && <NameDialog initial={naming.folder?.name ?? ''} title={naming.folder ? '폴더 이름 바꾸기' : '새 폴더'} onCancel={() => setNaming(null)} onSave={(n) => void saveName(n)} />}
    </div>
  )
}

/** 폴더 모양(뒷면 + 탭 + 앞면). 크기는 100×80 비율 */
function FolderShape({ dashed }: { dashed?: boolean }) {
  return (
    <svg viewBox="0 0 100 80" className="block w-full" aria-hidden>
      <path d="M4 8 a6 6 0 0 1 6 -6 H34 a6 6 0 0 1 4.6 2.2 L43 10 H90 a6 6 0 0 1 6 6 V72 a6 6 0 0 1 -6 6 H10 a6 6 0 0 1 -6 -6 Z" className={dashed ? 'fill-white stroke-forest/60' : 'fill-[#cfdcd4]'} strokeWidth={dashed ? 1.2 : 0} strokeDasharray={dashed ? '3 2.5' : undefined} />
      {!dashed && <path d="M4 24 a6 6 0 0 1 6 -6 H90 a6 6 0 0 1 6 6 V72 a6 6 0 0 1 -6 6 H10 a6 6 0 0 1 -6 -6 Z" className="fill-[#e6eee9]" />}
    </svg>
  )
}

/** 폴더 아이콘: 이름 · 책/기사 수 · 가장 최근에 건드린 책 */
function FolderTile({ folder, items, onOpen }: { folder: Folder; items: BookMeta[]; onOpen: () => void }) {
  const articles = items.filter((b) => b.kind === 'text').length
  const booksN = items.length - articles
  const recent = [...items].sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const info = items.length === 0 ? '비어 있음' : [booksN ? `책 ${booksN}` : '', articles ? `기사 ${articles}` : ''].filter(Boolean).join(' · ')
  return (
    <button type="button" onClick={onOpen} data-testid="folder-tile" className="relative block w-full text-left active:opacity-80">
      <FolderShape />
      <span className="absolute inset-x-0 bottom-0 top-[26%] flex flex-col justify-between px-3.5 pb-3 pt-1">
        <span className="line-clamp-2 break-words text-[17px] font-bold leading-tight text-forest" data-testid="folder-name">
          {folder.name}
        </span>
        <span className="block">
          <span className="block text-sm font-semibold text-neutral-700" data-testid="folder-info">
            {info}
          </span>
          {recent && <span className="mt-0.5 block truncate text-xs text-neutral-500">{recent.title}</span>}
        </span>
      </span>
    </button>
  )
}

function MoveRow({ label, on, onClick, icon }: { label: string; on: boolean; onClick: () => void; icon?: boolean }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        data-testid="move-row"
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left font-semibold ${on ? 'border-forest bg-forest-soft text-forest' : 'border-neutral-200'}`}
      >
        <span className="min-w-0 truncate">
          {icon && <FolderIcon size={16} className="-mt-0.5 mr-1.5 inline text-forest" />}
          {label}
        </span>
        {on && <Check size={18} />}
      </button>
    </li>
  )
}

function NameDialog({ initial, title, onCancel, onSave }: { initial: string; title: string; onCancel: () => void; onSave: (name: string) => void }) {
  const [v, setV] = useState(initial)
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4" onClick={onCancel}>
      <form
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          onSave(v)
        }}
        data-testid="folder-name-dialog"
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          maxLength={30}
          placeholder="예: 뉴스, 소설, 시험 준비"
          data-testid="folder-name-input"
          className="mt-4 w-full rounded-xl border border-neutral-300 px-3 py-3 text-[16px]"
        />
        <div className="mt-5 flex justify-between gap-3">
          <button type="button" onClick={onCancel} className="rounded-2xl border border-neutral-200 px-5 py-3 font-semibold">
            취소
          </button>
          <button type="submit" disabled={!v.trim()} data-testid="folder-name-save" className="rounded-2xl bg-forest px-6 py-3 font-semibold text-white disabled:opacity-50">
            저장
          </button>
        </div>
      </form>
    </div>
  )
}
