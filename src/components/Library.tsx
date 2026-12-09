import { mediaKind } from '../lib/media'
import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Check, ChevronLeft, Folder as FolderIcon, FolderInput, FolderPlus, LayoutGrid, Library as ShelfIcon, List, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { askConfirm } from '../lib/confirm'
import { deleteBook, deleteFolder, listBooks, listFolders, patchBook, putFolder } from '../lib/db'
import type { BookMeta, Folder } from '../lib/types'
import AddBookDialog from './AddBookDialog'
import BookCover from './BookCover'
import { CoverGrid, Shelf } from './BookViews'
import Dialog from './Dialog'
import FolderChar, { NewFolderChar } from './FolderChar'

// 서재는 2단계: 첫 화면 = 폴더 아이콘들 + 폴더에 넣지 않은 책, 폴더를 열면 그 안의 책.
// 열어 둔 폴더는 주소(#/folder/<id>)에 기억해, 읽기 화면에서 돌아와도 같은 폴더가 열린다.
const folderFromHash = (): string | null => {
  const m = location.hash.match(/^#\/folder\/(.+)$/)
  return m ? decodeURIComponent(m[1]) : null
}
const setHashFolder = (id: string | null) => history.replaceState(null, '', id ? `#/folder/${encodeURIComponent(id)}` : location.pathname + location.search)

const isOrig = (b: BookMeta) => b.mode === 'orig' && !!b.pdfPages
/** 「이어서 읽기」(읽던 책) / 「읽기 시작」 */
const readLabel = (b: BookMeta) => ((isOrig(b) ? (b.pdfPage ?? 0) > 0 : b.lastPage > 0) ? '이어서 읽기' : '읽기 시작')
const progressText = (b: BookMeta) =>
  isOrig(b) ? `${Math.min((b.pdfPage ?? 0) + 1, b.pdfPages ?? 1)} / ${b.pdfPages}쪽` : `${Math.min(b.lastPage + 1, b.pageCount)} / ${b.pageCountExact ? '' : '약 '}${b.pageCount}쪽`
const progressPct = (b: BookMeta) => Math.min(100, (isOrig(b) ? ((b.pdfPage ?? 0) + 1) / (b.pdfPages ?? 1) : (b.lastPage + 1) / Math.max(1, b.pageCount)) * 100)

const bookInfo = (b: BookMeta) => {
  const started = isOrig(b) ? (b.pdfPage ?? 0) > 0 : b.lastPage > 0
  return { pct: started ? progressPct(b) : 0, started, label: readLabel(b), text: progressText(b) }
}
type View = 'list' | 'cover' | 'shelf'
type Status = 'all' | 'reading' | 'new' | 'done'
const STATUS: { id: Status; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'reading', label: '읽는 중' },
  { id: 'new', label: '안 읽음' },
  { id: 'done', label: '다 읽음' },
]
const statusOf = (b: BookMeta): Exclude<Status, 'all'> => {
  const i = bookInfo(b)
  return !i.started ? 'new' : i.pct >= 100 ? 'done' : 'reading'
}
const loadView = (): View => {
  try {
    const v = localStorage.getItem('er-lib-view')
    return v === 'cover' || v === 'shelf' ? v : 'list'
  } catch {
    return 'list'
  }
}

/** 책을 서재에 넣은 날(기기 시간 기준) 예: 2026.11.29 */
function addedDate(ms: number): string {
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [openId, setOpenId] = useState<string | null>(folderFromHash)
  const [adding, setAdding] = useState(false)
  // 폴더 이름 창: 새로 만들기 · 이름 바꾸기 · 책을 옮기면서 새로 만들기(moveBook)
  const [naming, setNaming] = useState<{ folder?: Folder; moveBook?: string } | null>(null)
  const [menu, setMenu] = useState<{ book: BookMeta; top: number; right: number } | null>(null) // 카드 「⋯」 메뉴
  const [moving, setMoving] = useState<BookMeta | null>(null)
  const [view, setViewState] = useState<View>(loadView) // 목록 · 표지 · 책장
  const [status, setStatus] = useState<Status>('all')
  const setView = (v: View) => {
    setViewState(v)
    try {
      localStorage.setItem('er-lib-view', v)
    } catch {
      /* 저장 못 해도 이번엔 그대로 */
    }
  }
  const openMenu = (b: BookMeta, r: DOMRect) => setMenu({ book: b, top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) })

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
  useEffect(() => {
    window.addEventListener('er-sync-done', reload)
    return () => window.removeEventListener('er-sync-done', reload)
  }, [reload])

  const enter = (id: string | null) => {
    setOpenId(id)
    setHashFolder(id)
    window.scrollTo(0, 0)
  }

  const remove = async (b: BookMeta) => {
    if (!(await askConfirm(`「${b.title}」을(를) 서재에서 지울까요?\n읽던 자리도 함께 지워져요.`))) return
    await deleteBook(b.id)
    reload()
  }

  const inFolder = (id: string) => (books ?? []).filter((b) => b.folderId === id)
  const active = folders.find((f) => f.id === openId)
  const loose = (books ?? []).filter((b) => !b.folderId || !folders.some((f) => f.id === b.folderId))
  const scope = active ? inFolder(active.id) : loose
  const countOf = (st: Status) => (st === 'all' ? scope.length : scope.filter((b) => statusOf(b) === st).length)
  const shown = status === 'all' ? scope : scope.filter((b) => statusOf(b) === status)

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
    if (!(await askConfirm(`「${f.name}」 폴더를 지울까요?\n${n ? `안에 있는 책 ${n}권은 지워지지 않고 서재 첫 화면으로 나와요.` : '비어 있는 폴더예요.'}`))) return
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
        <header className="mb-2" data-testid="folder-header">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => enter(null)} data-testid="folder-back" className="-ml-2 flex items-center rounded-lg px-2 py-1 text-sm font-semibold text-forest">
              <ChevronLeft size={18} />
              서재
            </button>
            <span className="flex">
              <button type="button" onClick={() => setNaming({ folder: active })} aria-label="폴더 이름 바꾸기" data-testid="folder-rename" className="rounded-lg p-2 text-neutral-500">
                <Pencil size={18} />
              </button>
              <button type="button" onClick={() => void removeFolder(active)} aria-label="폴더 지우기" data-testid="folder-delete" className="-mr-2 rounded-lg p-2 text-red-700">
                <Trash2 size={18} />
              </button>
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <h1 className="flex min-w-0 items-center gap-2">
              <FolderChar id={active.id} count={inFolder(active.id).length} className="h-11 w-11 flex-none" />
              <span className="page-title min-w-0 truncate" style={{ fontSize: '1.5rem', lineHeight: '2rem' }}>
                {active.name}
              </span>
            </h1>
            <button type="button" onClick={() => setAdding(true)} className="flex-none rounded-2xl bg-forest px-4 py-2.5 font-semibold text-white">
              책 추가
            </button>
          </div>
        </header>
      ) : (
        <header className="mb-3 flex items-center justify-between">
          <h1 className="page-title">서재</h1>
          <button type="button" onClick={() => setAdding(true)} className="rounded-2xl bg-forest px-4 py-2.5 font-semibold text-white">
            책 추가
          </button>
        </header>
      )}

      {/* ---------- 첫 화면: 폴더 아이콘 ---------- */}
      {!active && books !== null && (books.length > 0 || folders.length > 0) && (
        <div className="mb-6 grid grid-cols-3 gap-x-2 gap-y-5 landscape:md:grid-cols-5 landscape:lg:grid-cols-7" data-testid="folder-grid">
          {folders.map((f) => (
            <FolderTile key={f.id} folder={f} items={inFolder(f.id)} onOpen={() => enter(f.id)} />
          ))}
          <button type="button" onClick={() => setNaming({})} data-testid="folder-new" className="block w-full text-center active:opacity-70">
            <NewFolderChar className="mx-auto block w-full max-w-[112px]" />
            <span className="mt-0.5 block text-[15px] font-semibold leading-tight text-forest">새 폴더</span>
            <span className="block text-xs text-transparent" aria-hidden>
              .
            </span>
          </button>
        </div>
      )}
      {!active && folders.length > 0 && loose.length > 0 && <h2 className="mb-2 text-sm font-bold text-neutral-500">폴더에 넣지 않은 책 {loose.length}</h2>}

      {books === null ? null : books.length === 0 && folders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-paper px-6 py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">아직 책이 없어요</p>
          <p className="mt-1 text-sm text-neutral-500">오른쪽 위 「책 추가」로 영어 PDF · 사진 · 붙여넣은 글을 추가해 보세요.
            읽을거리가 없으면 위쪽 「서재」 메뉴의 「무료 PDF」 · 「영어 뉴스」를 둘러보세요.</p>
        </div>
      ) : shown.length === 0 ? (
        active ? (
          <div className="rounded-3xl border border-dashed border-neutral-300 bg-paper px-6 py-10 text-center" data-testid="folder-empty">
            <FolderChar id={active?.id ?? 'x'} count={0} className="mx-auto mb-2 h-24 w-24" />
            <p className="font-semibold">이 폴더는 비어 있어요</p>
            <p className="mt-1 text-sm text-neutral-500">
              「책 추가」로 바로 넣거나, 서재 첫 화면에서 책 카드의 폴더 아이콘(<FolderInput size={14} className="-mt-0.5 inline" />)을 눌러 옮겨 담아요.
            </p>
          </div>
        ) : null
      ) : (
        <>
        {scope.length > 0 && (
          <div className="mb-3 flex items-center justify-between gap-2" data-testid="lib-toolbar">
            <div className="flex min-w-0 gap-1.5 overflow-x-auto" data-testid="status-chips">
              {STATUS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setStatus(c.id)}
                  aria-pressed={status === c.id}
                  data-testid={`status-${c.id}`}
                  className={`flex-none whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-semibold ${status === c.id ? 'border-forest bg-forest text-white' : 'border-neutral-300 text-neutral-600'}`}
                >
                  {c.label} {countOf(c.id)}
                </button>
              ))}
            </div>
            <div className="flex flex-none rounded-xl border border-neutral-300 p-0.5" role="group" aria-label="보기 방식" data-testid="view-switch">
              {([
                ['list', '목록', List],
                ['cover', '표지', LayoutGrid],
                ['shelf', '책장', ShelfIcon],
              ] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-label={`${label} 보기`}
                  aria-pressed={view === id}
                  data-testid={`view-${id}`}
                  className={`rounded-lg p-1.5 ${view === id ? 'bg-forest text-white' : 'text-neutral-500'}`}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
        )}
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-neutral-300 bg-paper px-4 py-8 text-center text-sm text-neutral-500" data-testid="status-empty">
            이 상태의 책이 없어요
          </p>
        ) : view === 'cover' ? (
          <CoverGrid books={shown} info={bookInfo} onOpen={onOpen} onMenu={openMenu} />
        ) : view === 'shelf' ? (
          <Shelf books={shown} info={bookInfo} onOpen={onOpen} onMenu={openMenu} />
        ) : (
        <ul className="grid gap-2.5 landscape:md:grid-cols-2 landscape:xl:grid-cols-3">
          {shown.map((b) => (
            <li key={b.id} className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-paper" data-testid="book-card" data-kind={b.kind ?? 'pdf'}>
              {/* 카드 전체가 「읽기」 버튼: 눌린 모습은 바로 뒤 .card-body에 보인다 */}
              <button type="button" onClick={() => onOpen(b.id)} className="card-hit absolute inset-0 z-0 h-full w-full" data-testid="book-open">
                <span className="sr-only">{`${b.title} ${readLabel(b)}`}</span>
              </button>
              <div className="card-body pointer-events-none relative flex items-center gap-2.5 p-2 pb-3">
                <BookCover book={b} small />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-neutral-500">
                    {b.kind === 'text' && b.sourceName && (
                      <>
                        <span data-testid="source-name">{b.sourceName}</span>
                        <span aria-hidden> · </span>
                      </>
                    )}
                    <span data-testid="added-date">{addedDate(b.createdAt)} 추가</span>
                    {b.videoUrl && (
                      <>
                        <span aria-hidden> · </span>
                        <span className="font-semibold text-forest" data-testid="video-badge">{mediaKind(b.videoUrl) === 'audio' ? '오디오 같이 듣기' : '영상 같이 보기'}</span>
                      </>
                    )}
                  </p>
                  <h2 className="line-clamp-3 break-words text-[15.5px] font-bold leading-snug">{b.title}</h2>
                </div>
                {/* 오른쪽 열: 위에 「⋯」(폴더로 이동 · 삭제), 아래에 읽기 상태 */}
                <div className="flex min-w-[66px] flex-none flex-col items-end justify-between self-stretch">
                  <button
                    type="button"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      setMenu({ book: b, top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) })
                    }}
                    aria-label={`${b.title} 더 보기`}
                    aria-haspopup="menu"
                    data-testid="book-menu"
                    className="pointer-events-auto relative z-10 -mr-1 -mt-1 rounded-lg p-1 text-neutral-400"
                  >
                    <MoreHorizontal size={20} />
                  </button>
                  <p className="text-right text-xs leading-tight text-neutral-500" data-testid="read-status">
                    <b className="block text-[13px] text-forest">{readLabel(b)}</b>
                    {progressText(b)}
                  </p>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-forest-soft" aria-hidden>
                <div className="h-full bg-forest" style={{ width: `${progressPct(b)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        )}
        </>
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

      {/* ---------- 카드 「⋯」 메뉴 ---------- */}
      {menu && (
        <>
          <div className="fixed inset-0 z-[55]" onClick={() => setMenu(null)} />
          <div role="menu" className="fixed z-[56] w-44 overflow-hidden rounded-2xl border border-neutral-200 bg-paper py-1 shadow-xl" style={{ top: menu.top, right: menu.right }} data-testid="book-menu-list">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMoving(menu.book)
                setMenu(null)
              }}
              data-testid="menu-move"
              className="flex w-full items-center gap-2 px-4 py-3 text-left font-semibold text-ink"
            >
              <FolderInput size={18} className="text-neutral-500" />
              폴더로 이동
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const bk = menu.book
                setMenu(null)
                void remove(bk)
              }}
              data-testid="menu-delete"
              className="flex w-full items-center gap-2 px-4 py-3 text-left font-semibold text-red-700"
            >
              <Trash2 size={18} />
              삭제
            </button>
          </div>
        </>
      )}

      {/* ---------- 폴더로 이동 ---------- */}
      {moving && !naming && (
        <Dialog title="폴더로 이동" subtitle={<span className="line-clamp-1">{moving.title}</span>} onClose={() => setMoving(null)} testId="move-sheet">
          <ul className="mt-2 space-y-1.5">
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
        </Dialog>
      )}

      {naming && <NameDialog initial={naming.folder?.name ?? ''} title={naming.folder ? '폴더 이름 바꾸기' : '새 폴더'} onCancel={() => setNaming(null)} onSave={(n) => void saveName(n)} />}
    </div>
  )
}

/** 폴더 아이콘(캐릭터): 이름 · 책/기사 수 */
function FolderTile({ folder, items, onOpen }: { folder: Folder; items: BookMeta[]; onOpen: () => void }) {
  const articles = items.filter((b) => b.kind === 'text').length
  const booksN = items.length - articles
  const info = items.length === 0 ? '비어 있음' : [booksN ? `책 ${booksN}` : '', articles ? `기사 ${articles}` : ''].filter(Boolean).join(' · ')
  return (
    <button type="button" onClick={onOpen} data-testid="folder-tile" className="block w-full text-center active:opacity-70">
      <FolderChar id={folder.id} count={items.length} className="mx-auto block w-full max-w-[112px]" />
      <span className="mt-0.5 line-clamp-2 break-words text-[15px] font-semibold leading-tight text-ink" data-testid="folder-name">
        {folder.name}
      </span>
      <span className="mt-0.5 block text-xs text-neutral-500" data-testid="folder-info">
        {info}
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
    <Dialog
      title={title}
      onClose={onCancel}
      z={60}
      testId="folder-name-dialog"
      onSubmit={() => onSave(v)}
      footer={
        <button type="submit" disabled={!v.trim()} data-testid="folder-name-save" className="w-full rounded-2xl bg-forest py-3 font-semibold text-white disabled:opacity-50">
          저장
        </button>
      }
    >
      <input
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        maxLength={30}
        placeholder="예: 뉴스, 소설, 시험 준비"
        data-testid="folder-name-input"
        className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-3 text-[16px]"
      />
    </Dialog>
  )
}
