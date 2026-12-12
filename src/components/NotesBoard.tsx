import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, StickyNote } from 'lucide-react'
import { allBooks, allNotes } from '../lib/db'
import { POSTIT, POSTIT_COLORS, postitOf } from '../lib/noteColors'
import type { Note, PostitColor, WordLoc } from '../lib/types'

type Filter = 'all' | PostitColor

const dateOf = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
}

/** 포스트잇(메모) 내용을 글로 모은다: 색 → 책 → 인용 · 메모 */
function exportText(items: { n: Note; title: string }[], filter: Filter): string {
  const groups = (filter === 'all' ? POSTIT_COLORS : [filter]).map((c) => ({ c, list: items.filter((x) => postitOf(x.n) === c) })).filter((g) => g.list.length)
  return groups
    .map((g) => {
      const head = `■ ${POSTIT[g.c].ko} 포스트잇 (${g.list.length})`
      const body = g.list.map((x) => `[${x.title}]\n“${x.n.text.replace(/\s+/g, ' ').trim()}”\n${x.n.note ?? ''}`.trim()).join('\n\n')
      return `${head}\n\n${body}`
    })
    .join('\n\n\n')
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    /* 아래 예전 방식으로 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/** 「포스트잇」 탭: 모든 책의 메모를 포스트잇 모양으로 모아 보고, 색별로 거르고, 글로 복사 · 저장한다 */
export default function NotesBoard({ onOpen }: { onOpen: (id: string, at?: WordLoc) => void }) {
  const [items, setItems] = useState<{ n: Note; title: string }[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [bookId, setBookId] = useState('all')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let alive = true
    const load = () =>
      void Promise.all([allNotes(), allBooks()]).then(([notes, books]) => {
        if (!alive) return
        const title = new Map(books.map((b) => [b.id, b.title]))
        setItems(
          notes
            .filter((n) => (n.note ?? '').trim() !== '' && title.has(n.bookId))
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((n) => ({ n, title: title.get(n.bookId) as string })),
        )
      })
    load()
    window.addEventListener('er-sync-done', load)
    return () => {
      alive = false
      window.removeEventListener('er-sync-done', load)
    }
  }, [])

  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const x of items ?? []) m[postitOf(x.n)] = (m[postitOf(x.n)] ?? 0) + 1
    return m
  }, [items])
  // 책별 장수(이름순이 아니라 메모가 많은 책 먼저)
  const books = useMemo(() => {
    const m = new Map<string, { id: string; title: string; n: number }>()
    for (const x of items ?? []) {
      const b = m.get(x.n.bookId) ?? { id: x.n.bookId, title: x.title, n: 0 }
      b.n++
      m.set(x.n.bookId, b)
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.title.localeCompare(b.title))
  }, [items])
  const shown = (items ?? []).filter((x) => (filter === 'all' || postitOf(x.n) === filter) && (bookId === 'all' || x.n.bookId === bookId))

  const flash = (t: string) => {
    setMsg(t)
    window.setTimeout(() => setMsg(''), 2500)
  }
  const bookTitle = books.find((b) => b.id === bookId)?.title
  const label = `${bookTitle ? `「${bookTitle}」 ` : ''}${filter === 'all' ? '전체' : `${POSTIT[filter].ko} 포스트잇`}`

  return (
    <div data-testid="notes-board">
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="포스트잇 색">
        <button
          type="button"
          onClick={() => setFilter('all')}
          aria-pressed={filter === 'all'}
          data-testid="postit-filter-all"
          className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${filter === 'all' ? 'border-transparent bg-forest-soft font-extrabold text-forest' : 'border-transparent text-neutral-500'}`}
        >
          전체 {items ? items.length : ''}
        </button>
        {POSTIT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            aria-label={`${POSTIT[c].ko} 포스트잇만 보기`}
            data-testid={`postit-filter-${c}`}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-sm font-semibold ${filter === c ? 'border-forest ring-2 ring-forest' : 'border-neutral-300'} ${(counts[c] ?? 0) === 0 ? 'opacity-50' : ''}`}
          >
            <span className={`h-3.5 w-3.5 rounded-sm border border-black/15 ${POSTIT[c].paper}`} />
            <span className="text-neutral-700">{counts[c] ?? 0}</span>
          </button>
        ))}
      </div>

      {books.length > 1 && (
        <label className="mb-3 flex items-center gap-2 text-sm">
          <span className="flex-none font-semibold text-neutral-600">책</span>
          <select
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            data-testid="notes-book"
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-paper px-3 py-2 text-[15px]"
          >
            <option value="all">모든 책 ({items?.length ?? 0})</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({b.n})
              </option>
            ))}
          </select>
        </label>
      )}
      {items === null && <p className="py-8 text-center text-sm text-neutral-500">불러오는 중…</p>}
      {items !== null && items.length === 0 && (
        <p className="rounded-xl bg-forest-soft px-3 py-4 text-sm leading-relaxed text-neutral-600" data-testid="notes-empty">
          아직 포스트잇이 없어요. 책을 읽다가 글을 고르고 <b>메모</b>를 남기면 여기에 모여요.
        </p>
      )}
      {items !== null && items.length > 0 && shown.length === 0 && (
        <p className="py-6 text-center text-sm text-neutral-500" data-testid="notes-empty-color">
          이 색의 포스트잇이 없어요.
        </p>
      )}

      {shown.length > 0 && (
        <>
          <div className="mb-3 flex items-center gap-2">
            <span className="min-w-0 flex-1 text-xs leading-snug text-neutral-500" data-testid="notes-count">
              {label} {shown.length}장
            </span>
            <button
              type="button"
              onClick={() => void copyText(exportText(shown, filter)).then((ok) => flash(ok ? `${label} ${shown.length}장을 복사했어요.` : '복사하지 못했어요.'))}
              data-testid="notes-copy"
              className="flex flex-none items-center gap-1 whitespace-nowrap rounded-xl border border-neutral-300 px-3 py-1.5 text-sm font-semibold text-neutral-700 active:bg-neutral-100"
            >
              <Copy size={15} />
              복사
            </button>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([exportText(shown, filter)], { type: 'text/plain;charset=utf-8' })
                const a = document.createElement('a')
                a.href = URL.createObjectURL(blob)
                a.download = `english-reader-postits${filter === 'all' ? '' : `-${filter}`}.txt`
                document.body.appendChild(a)
                a.click()
                a.remove()
                window.setTimeout(() => URL.revokeObjectURL(a.href), 2000)
                flash('글 파일로 저장했어요.')
              }}
              data-testid="notes-save"
              className="flex flex-none items-center gap-1 whitespace-nowrap rounded-xl border border-neutral-300 px-3 py-1.5 text-sm font-semibold text-neutral-700 active:bg-neutral-100"
            >
              <Download size={15} />
              파일
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-3.5" data-testid="notes-grid">
            {shown.map(({ n, title }, i) => {
              const pc = postitOf(n)
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(n.bookId, { mode: 'reflow', para: n.para })}
                    data-testid="postit-card"
                    data-postit={pc}
                    aria-label={`${title}의 ${POSTIT[pc].ko} 포스트잇: ${n.note}`}
                    className={`flex h-full min-h-[8.5rem] w-full flex-col rounded-sm p-3 text-left shadow-[0_8px_14px_-6px_rgba(0,0,0,0.45)] transition-transform active:scale-[0.98] ${POSTIT[pc].paper} ${i % 2 ? 'rotate-[0.8deg]' : '-rotate-[0.8deg]'}`}
                  >
                    <span className="flex items-start gap-1 border-b border-black/15 pb-1.5 text-[12px] font-bold leading-snug text-black/70" data-testid="postit-book">
                      <StickyNote size={13} className="mt-px flex-none" />
                      <span className="line-clamp-2 min-w-0 flex-1 break-words">{title}</span>
                    </span>
                    <span className="mt-2 line-clamp-6 whitespace-pre-wrap break-words text-[14px] leading-snug text-ink">{n.note}</span>
                    <span className="mt-2 line-clamp-2 border-l-2 border-black/25 pl-2 font-serif text-[11.5px] leading-snug text-black/55">{n.text}</span>
                    <span className="mt-auto pt-2 text-right text-[11px] text-black/50">{dateOf(n.updatedAt)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {msg && (
        <p className="fixed bottom-6 left-1/2 z-[80] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg" role="status" data-testid="notes-msg">
          {msg}
        </p>
      )}
    </div>
  )
}
