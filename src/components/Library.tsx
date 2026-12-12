import { mediaKind } from '../lib/media'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Check, Folder as FolderIcon, FolderInput, FolderPlus, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { askConfirm } from '../lib/confirm'
import { deleteBook, deleteFolder, listBooks, listFolders, patchBook, putFolder } from '../lib/db'
import type { BookMeta, Folder } from '../lib/types'
import AddBookDialog from './AddBookDialog'
import BookCover from './BookCover'
import Dialog from './Dialog'
import FolderChar from './FolderChar'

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

export default function Library({ onOpen }: { onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<BookMeta[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [openId, setOpenId] = useState<string | null>(folderFromHash)
  const [adding, setAdding] = useState(false)
  // 폴더 이름 창: 새로 만들기 · 이름 바꾸기 · 책을 옮기면서 새로 만들기(moveBook)
  const [naming, setNaming] = useState<{ folder?: Folder; moveBook?: string } | null>(null)
  const [menu, setMenu] = useState<{ book: BookMeta; top: number; right: number } | null>(null) // 카드 「⋯」 메뉴
  const [moving, setMoving] = useState<BookMeta | null>(null)

  // ---- 책 카드를 꾹 눌러(마우스는 그냥) 끌어서 폴더 아이콘 위에 놓으면 그 폴더로 옮긴다 ----
  const dragRef = useRef<{ book: BookMeta; sx: number; sy: number; touch: boolean; active: boolean; timer?: number; scroller?: number } | null>(null)
  const posRef = useRef({ x: 0, y: 0 })
  const suppressClick = useRef(0)
  const [drag, setDrag] = useState<{ book: BookMeta; x: number; y: number } | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const dropAt = (x: number, y: number): string | null => document.elementFromPoint(x, y)?.closest('[data-drop-folder]')?.getAttribute('data-drop-folder') ?? null

  // 창에 붙이는 리스너는 늘 같은 함수여야 떼어낼 수 있다 → 고정 껍데기가 매 렌더의 최신 처리 함수를 부른다
  const live = useRef({ move: (_e: PointerEvent) => {}, up: (_e: PointerEvent) => {}, cancel: () => {} })
  const stable = useRef({ move: (e: PointerEvent) => live.current.move(e), up: (e: PointerEvent) => live.current.up(e), cancel: () => live.current.cancel() })
  const endDrag = useCallback(() => {
    const d = dragRef.current
    if (d?.timer) window.clearTimeout(d.timer)
    if (d?.scroller) window.clearInterval(d.scroller)
    dragRef.current = null
    setDrag(null)
    setOverId(null)
    window.removeEventListener('pointermove', stable.current.move)
    window.removeEventListener('pointerup', stable.current.up)
    window.removeEventListener('pointercancel', stable.current.cancel)
  }, [])
  const activate = () => {
    const d = dragRef.current
    if (!d || d.active) return
    d.active = true
    try {
      navigator.vibrate?.(15)
    } catch {
      /* 진동이 없는 기기 */
    }
    setDrag({ book: d.book, x: posRef.current.x, y: posRef.current.y })
    // 화면 위 · 아래 끝으로 끌면 목록이 저절로 넘어간다(폴더가 위에 있을 때 쓴다)
    d.scroller = window.setInterval(() => {
      const y = posRef.current.y
      if (y < 90) window.scrollBy(0, -14)
      else if (y > window.innerHeight - 90) window.scrollBy(0, 14)
    }, 16)
  }
  function onDragMove(e: PointerEvent) {
    const d = dragRef.current
    if (!d) return
    posRef.current = { x: e.clientX, y: e.clientY }
    if (!d.active) {
      const moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy)
      if (d.touch ? moved > 8 : moved > 6) {
        if (d.touch) endDrag() // 길게 누르기 전에 손가락이 움직였다 = 화면을 넘기는 중
        else activate()
      }
      return
    }
    setDrag({ book: d.book, x: e.clientX, y: e.clientY })
    setOverId(dropAt(e.clientX, e.clientY))
  }
  function onDragUp(e: PointerEvent) {
    const d = dragRef.current
    if (!d) return
    if (d.active) {
      suppressClick.current = Date.now()
      const to = dropAt(e.clientX, e.clientY)
      const book = d.book
      endDrag()
      if (to === '__new') setNaming({ moveBook: book.id })
      else if (to) {
        const f = folders.find((x) => x.id === to)
        if (f && book.folderId !== to) {
          void patchBook(book.id, { folderId: to }).then(() => {
            setNotice(`「${book.title.length > 24 ? `${book.title.slice(0, 24)}…` : book.title}」을(를) 「${f.name}」 폴더에 넣었어요`)
            window.setTimeout(() => setNotice(''), 2600)
            reload()
          })
        }
      }
    } else endDrag()
  }
  function onDragCancel() {
    endDrag()
  }
  live.current = { move: onDragMove, up: onDragUp, cancel: onDragCancel }
  const startPress = (e: React.PointerEvent, b: BookMeta) => {
    if (active) return // 폴더 안에서는 끌어 옮기지 않는다(폴더 아이콘이 없다)
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if ((e.target as HTMLElement).closest('[data-testid=book-menu]')) return
    const touch = e.pointerType !== 'mouse'
    posRef.current = { x: e.clientX, y: e.clientY }
    const d: NonNullable<typeof dragRef.current> = { book: b, sx: e.clientX, sy: e.clientY, touch, active: false }
    dragRef.current = d
    if (touch) d.timer = window.setTimeout(activate, 380)
    window.addEventListener('pointermove', stable.current.move)
    window.addEventListener('pointerup', stable.current.up)
    window.addEventListener('pointercancel', stable.current.cancel)
  }
  // 끄는 동안에는 화면이 같이 밀리지 않게(iOS는 처음부터 등록해 둔 non-passive 리스너여야 막힌다)
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (dragRef.current?.active) e.preventDefault()
    }
    window.addEventListener('touchmove', block, { passive: false })
    return () => {
      window.removeEventListener('touchmove', block)
      endDrag()
    }
  }, [endDrag])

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
  const shown = active ? inFolder(active.id) : (books ?? [])
  // 「이어 읽기」: 읽던 자리가 있는 책 중 가장 최근에 읽은 것(전체 보기에서만)
  const hasProgress = (b: BookMeta) => (isOrig(b) ? (b.pdfPage ?? 0) > 0 : b.lastPage > 0)
  const recent = active ? undefined : shown.find(hasProgress)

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
      <header className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-neutral-400">내가 읽는 책</p>
          <h1 className="page-title">서재</h1>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          aria-label="책 추가"
          data-testid="add-book"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-forest text-white shadow-sm"
        >
          <Plus size={24} />
        </button>
      </header>

      {/* ---------- 폴더: 글자 칩(전체 · 폴더들 · ＋ 폴더). 칩 위에 책 카드를 끌어다 놓으면 그 폴더로 들어간다 ---------- */}
      {books !== null && (books.length > 0 || folders.length > 0) && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-0.5" role="tablist" aria-label="폴더" data-testid="folder-grid">
          <button
            type="button"
            role="tab"
            aria-selected={!active}
            onClick={() => enter(null)}
            data-testid="folder-all"
            className={`flex-none whitespace-nowrap rounded-full px-4 py-2 text-[14px] ${!active ? 'bg-forest-soft font-extrabold text-forest' : 'font-semibold text-neutral-500 active:bg-neutral-100'}`}
          >
            전체
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active?.id === f.id}
              onClick={() => enter(f.id)}
              data-testid="folder-tile"
              data-drop-folder={f.id}
              className={`flex-none whitespace-nowrap rounded-full px-4 py-2 text-[14px] transition-transform ${overId === f.id ? 'scale-105 bg-forest-soft ring-2 ring-forest' : active?.id === f.id ? 'bg-forest-soft font-extrabold text-forest' : 'font-semibold text-neutral-500 active:bg-neutral-100'}`}
            >
              <span data-testid="folder-name">{f.name}</span>
              <span className="ml-1 text-xs font-semibold text-neutral-400" data-testid="folder-info">
                {inFolder(f.id).length}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setNaming({})}
            data-testid="folder-new"
            data-drop-folder="__new"
            className={`flex flex-none items-center gap-1 whitespace-nowrap rounded-full border border-dashed px-3.5 py-2 text-[14px] font-semibold text-neutral-500 active:bg-neutral-100 ${overId === '__new' ? 'border-forest bg-forest-soft ring-2 ring-forest' : 'border-neutral-300'}`}
          >
            <FolderPlus size={15} />폴더
          </button>
        </div>
      )}
      {active && (
        <div className="-mt-1 mb-3 flex items-center justify-between" data-testid="folder-header">
          <h2 className="min-w-0 truncate text-[15px] font-bold" data-testid="folder-title">
            {active.name}
          </h2>
          <span className="flex">
            <button type="button" onClick={() => setNaming({ folder: active })} aria-label="폴더 이름 바꾸기" data-testid="folder-rename" className="rounded-lg p-2 text-neutral-500">
              <Pencil size={18} />
            </button>
            <button type="button" onClick={() => void removeFolder(active)} aria-label="폴더 지우기" data-testid="folder-delete" className="-mr-2 rounded-lg p-2 text-red-700">
              <Trash2 size={18} />
            </button>
          </span>
        </div>
      )}
      {!active && folders.length > 0 && shown.length > 0 && (
        <p className="mb-3 text-xs text-neutral-400" data-testid="drag-hint">
          책 카드를 꾹 눌렀다가 위의 폴더 칩으로 끌어다 놓으면 폴더에 들어가요
        </p>
      )}

      {/* ---------- 이어 읽기 ---------- */}
      {recent && (
        <button
          type="button"
          onClick={() => onOpen(recent.id)}
          data-testid="resume-card"
          className="relative mb-5 flex w-full items-center gap-4 overflow-hidden rounded-3xl bg-forest-soft p-4 pb-5 text-left"
        >
          <BookCover book={recent} />
          <span className="min-w-0 flex-1">
            <span className="block text-[11.5px] font-extrabold tracking-wide text-forest/70">이어 읽기</span>
            <span className="mt-1 line-clamp-2 block font-serif text-[19px] font-bold leading-tight">{recent.title}</span>
            <span className="mt-1 block text-[13px] text-neutral-500">{progressText(recent)}</span>
            <span className="mt-2.5 inline-block rounded-full bg-forest px-4 py-2 text-[13.5px] font-bold text-white">이어서 읽기</span>
          </span>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/60" aria-hidden>
            <span className="block h-full bg-forest" style={{ width: `${progressPct(recent)}%` }} />
          </span>
        </button>
      )}
      {shown.length > 0 && !active && (
        <div className="mb-2 flex items-baseline gap-2 px-0.5">
          <h2 className="text-[15.5px] font-bold">모든 책</h2>
          <span className="text-[13px] text-neutral-400">{shown.length}</span>
        </div>
      )}

      {books === null ? null : books.length === 0 && folders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-paper px-6 py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">아직 책이 없어요</p>
          <p className="mt-1 text-sm text-neutral-500">오른쪽 위 ＋ 버튼으로 영어 PDF · 사진 · 붙여넣은 글을 추가해 보세요.
            읽을거리가 없으면 아래 메뉴의 「추천」을 둘러보세요.</p>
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
        <ul className="grid gap-2.5 landscape:md:grid-cols-2 landscape:xl:grid-cols-3">
          {shown.map((b) => (
            <li
              key={b.id}
              onPointerDown={(e) => startPress(e, b)}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative select-none overflow-hidden rounded-2xl bg-paper shadow-[0_0_0_1px_rgba(0,0,0,0.05)] [-webkit-touch-callout:none] ${drag?.book.id === b.id ? 'opacity-40' : ''}`}
              data-testid="book-card"
              data-kind={b.kind ?? 'pdf'}
            >
              {/* 카드 전체가 「읽기」 버튼: 눌린 모습은 바로 뒤 .card-body에 보인다 */}
              <button
                type="button"
                onClick={() => {
                  if (Date.now() - suppressClick.current < 250) return // 끌어다 놓은 직후의 눌림은 읽기로 치지 않는다
                  onOpen(b.id)
                }}
                className="card-hit absolute inset-0 z-0 h-full w-full"
                data-testid="book-open"
              >
                <span className="sr-only">{`${b.title} ${readLabel(b)}`}</span>
              </button>
              <div className="card-body pointer-events-none relative flex items-center gap-3 p-3 pb-4">
                <BookCover book={b} small />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-neutral-500">
                    {b.kind === 'text' && b.sourceName && (
                      <>
                        <span data-testid="source-name">{b.sourceName}</span>
                        <span aria-hidden> · </span>
                      </>
                    )}
                    <span data-testid="read-status">{progressText(b)}</span>
                    {b.videoUrl && (
                      <>
                        <span aria-hidden> · </span>
                        <span className="font-semibold text-forest" data-testid="video-badge">{mediaKind(b.videoUrl) === 'audio' ? '오디오 같이 듣기' : '영상 같이 보기'}</span>
                      </>
                    )}
                  </p>
                  <h2 className="mt-0.5 line-clamp-2 break-words text-[16px] font-bold leading-snug">{b.title}</h2>
                </div>
                {/* 오른쪽 열: 위에 「⋯」(폴더로 이동 · 삭제), 아래에 진행률 */}
                <div className="flex min-w-[40px] flex-none flex-col items-end justify-between gap-3 self-stretch">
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
                  <span className="text-[13px] font-bold text-neutral-400" data-testid="read-pct">
                    {Math.round(progressPct(b))}%
                  </span>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-forest-soft" aria-hidden>
                <div className="h-full bg-forest" style={{ width: `${progressPct(b)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {drag && (
        // 손가락에 가리지 않게 손가락 위쪽(화면 밖으로 안 나가게)에 띄우고, 어느 폴더에 놓게 되는지도 글로 보여 준다
        <div
          className="pointer-events-none fixed z-[90] w-48 rounded-2xl border-2 border-forest bg-paper p-1.5 shadow-2xl"
          style={{ left: Math.min(Math.max(8, drag.x - 96), window.innerWidth - 192 - 8), top: Math.max(8, drag.y - 124) }}
          data-testid="drag-ghost"
        >
          <div className="flex items-center gap-2">
            <BookCover book={drag.book} small />
            <span className="line-clamp-3 min-w-0 text-[13px] font-bold leading-tight">{drag.book.title}</span>
          </div>
          <p className={`mt-1 rounded-lg px-2 py-1 text-center text-[12px] font-bold ${overId ? 'bg-forest text-white' : 'bg-neutral-100 text-neutral-500'}`} data-testid="drag-target">
            {overId === '__new' ? '새 폴더 만들어 넣기' : overId ? `「${folders.find((f) => f.id === overId)?.name ?? ''}」에 넣기` : '폴더 위에서 손을 떼세요'}
          </p>
        </div>
      )}
      {notice && (
        <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-[80] mx-auto w-fit max-w-[90%] rounded-2xl bg-ink px-4 py-2.5 text-center text-sm font-semibold text-white shadow-xl" data-testid="drop-notice">
          {notice}
        </div>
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
