import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Check, Folder as FolderIcon, FolderInput, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { deleteBook, deleteFolder, listBooks, listFolders, patchBook, putFolder } from '../lib/db'
import type { BookMeta, Folder } from '../lib/types'
import AddBookDialog from './AddBookDialog'
import BookCover from './BookCover'

/** 'all' = 전체, 그 밖에는 폴더 id */
type Filter = 'all' | string

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [adding, setAdding] = useState(false)
  // 폴더 이름 창: 새로 만들기(id 없음) · 이름 바꾸기 · 책을 옮기면서 새로 만들기(moveBook)
  const [naming, setNaming] = useState<{ folder?: Folder; moveBook?: string } | null>(null)
  const [moving, setMoving] = useState<BookMeta | null>(null)

  const reload = useCallback(() => {
    void Promise.all([listBooks(), listFolders()]).then(([b, f]) => {
      setBooks(b)
      setFolders(f)
      setFilter((cur) => (cur !== 'all' && !f.some((x) => x.id === cur) ? 'all' : cur))
    })
  }, [])
  useEffect(reload, [reload])

  const remove = async (b: BookMeta) => {
    if (!confirm(`「${b.title}」을(를) 서재에서 지울까요?\n읽던 자리도 함께 지워져요.`)) return
    await deleteBook(b.id)
    reload()
  }

  const count = (id: string) => (books ?? []).filter((b) => b.folderId === id).length
  const active = folders.find((f) => f.id === filter)
  const shown = (books ?? []).filter((b) => filter === 'all' || b.folderId === filter)
  const folderName = (id?: string) => folders.find((f) => f.id === id)?.name

  const saveName = async (name: string) => {
    const t = name.trim()
    if (!t || !naming) return
    if (naming.folder) {
      await putFolder({ ...naming.folder, name: t })
    } else {
      const f: Folder = { id: crypto.randomUUID(), name: t, createdAt: Date.now() }
      await putFolder(f)
      if (naming.moveBook) await patchBook(naming.moveBook, { folderId: f.id })
      setFilter(f.id)
    }
    setNaming(null)
    setMoving(null)
    reload()
  }

  const removeFolder = async (f: Folder) => {
    const n = count(f.id)
    if (!confirm(`「${f.name}」 폴더를 지울까요?\n${n ? `안에 있는 책 ${n}권은 지워지지 않고 「전체」에 남아요.` : '비어 있는 폴더예요.'}`)) return
    await deleteFolder(f.id)
    setFilter('all')
    reload()
  }

  const moveTo = async (b: BookMeta, folderId: string | undefined) => {
    await patchBook(b.id, { folderId })
    setMoving(null)
    reload()
  }

  const chip = (on: boolean) =>
    `flex items-center whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold ${on ? 'border-forest bg-forest text-white' : 'border-neutral-300 bg-white text-neutral-700'}`

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-forest">서재</h1>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark"
        >
          책 추가
        </button>
      </header>

      {/* ---------- 폴더 ---------- */}
      {books !== null && (books.length > 0 || folders.length > 0) && (
        <div className="mb-4" data-testid="folder-bar">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFilter('all')} className={chip(filter === 'all')} data-testid="folder-all">
              전체
              <Count n={books.length} on={filter === 'all'} />
            </button>
            {folders.map((f) => (
              <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={`${chip(filter === f.id)} max-w-full`} data-testid="folder-chip">
                <FolderIcon size={14} className="-mt-0.5 mr-1 inline flex-none" />
                <span className="min-w-0 max-w-[9.5rem] truncate">{f.name}</span>
                <Count n={count(f.id)} on={filter === f.id} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setNaming({})}
              data-testid="folder-new"
              className="flex items-center whitespace-nowrap rounded-full border border-dashed border-forest/60 px-3.5 py-1.5 text-sm font-semibold text-forest"
            >
              <FolderPlus size={14} className="mr-1 flex-none" />새 폴더
            </button>
          </div>
          {active && (
            <div className="mt-2 flex items-center justify-between rounded-xl bg-forest-soft px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-semibold text-forest">
                <FolderIcon size={15} className="-mt-0.5 mr-1 inline" />
                {active.name}
              </span>
              <span className="flex flex-none gap-1">
                <button type="button" onClick={() => setNaming({ folder: active })} data-testid="folder-rename" className="rounded-lg px-2 py-1 font-semibold text-forest active:bg-white/60">
                  <Pencil size={14} className="-mt-0.5 mr-1 inline" />이름 바꾸기
                </button>
                <button type="button" onClick={() => void removeFolder(active)} data-testid="folder-delete" className="rounded-lg px-2 py-1 font-semibold text-red-700 active:bg-white/60">
                  <Trash2 size={14} className="-mt-0.5 mr-1 inline" />폴더 지우기
                </button>
              </span>
            </div>
          )}
        </div>
      )}

      {books === null ? null : books.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">아직 책이 없어요</p>
          <p className="mt-1 text-sm text-neutral-500">오른쪽 위 「책 추가」로 영어 PDF · 사진 · 붙여넣은 글을 추가해 보세요.
            읽을거리가 없으면 위쪽 「서재」 메뉴의 「무료 PDF」 · 「영어 뉴스」를 둘러보세요.</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-10 text-center" data-testid="folder-empty">
          <FolderIcon className="mx-auto mb-3 text-forest" size={32} />
          <p className="font-semibold">이 폴더는 비어 있어요</p>
          <p className="mt-1 text-sm text-neutral-500">「전체」에서 책 카드의 폴더 아이콘(<FolderInput size={14} className="-mt-0.5 inline" />)을 눌러 옮겨 담아요.</p>
        </div>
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
                {(b.kind === 'text' && b.sourceName) || (filter === 'all' && b.folderId && folderName(b.folderId)) ? (
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-neutral-500">
                    {b.kind === 'text' && b.sourceName && <span data-testid="source-name">{b.sourceName}</span>}
                    {filter === 'all' && b.folderId && folderName(b.folderId) && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-forest-soft px-2 py-0.5 font-semibold text-forest" data-testid="card-folder">
                        <FolderIcon size={11} />
                        {folderName(b.folderId)}
                      </span>
                    )}
                  </p>
                ) : null}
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
            const into = filter !== 'all' ? patchBook(id, { folderId: filter }) : Promise.resolve()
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
              <MoveRow label="폴더 없음" on={!moving.folderId} onClick={() => void moveTo(moving, undefined)} />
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

/** 폴더 이름 옆 책 수. 이름 끝 숫자(예: 뉴스 202611)와 헷갈리지 않게 따로 동그란 표시로 */
function Count({ n, on }: { n: number; on: boolean }) {
  return (
    <span
      data-testid="folder-count"
      className={`ml-2 flex-none rounded-full px-1.5 text-xs font-bold leading-5 ${on ? 'bg-white/25 text-white' : 'bg-neutral-100 text-neutral-600'}`}
    >
      {n}
    </span>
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
