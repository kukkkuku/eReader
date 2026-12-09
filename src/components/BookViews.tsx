import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import type { BookMeta } from '../lib/types'
import BookCover from './BookCover'

export type MenuAt = (b: BookMeta, r: DOMRect) => void

/** 책등 색(책마다 고정): 차분한 8색 */
const SPINES = [
  { bg: '#2f5d50', fg: '#f4efe3' },
  { bg: '#8a3b3b', fg: '#f6e9df' },
  { bg: '#2d4a6b', fg: '#e9eef5' },
  { bg: '#b07d2b', fg: '#fff6e0' },
  { bg: '#5b3f6b', fg: '#f1e8f5' },
  { bg: '#3d6b6b', fg: '#e8f3f3' },
  { bg: '#7a5230', fg: '#f7ecdd' },
  { bg: '#4a4f57', fg: '#eceef1' },
]
const PAPER = { bg: '#e9dfc8', fg: '#3b3427' } // 기사(얇은 잡지 느낌)
const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

type Info = { pct: number; started: boolean; label: string; text: string }

/** 표지 보기: 책 표지 모양(2:3) 카드를 3열(가로로 눕히면 더 많이)로 */
export function CoverGrid({ books, info, onOpen, onMenu }: { books: BookMeta[]; info: (b: BookMeta) => Info; onOpen: (id: string) => void; onMenu: MenuAt }) {
  return (
    <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 landscape:md:grid-cols-5 landscape:xl:grid-cols-7" data-testid="cover-grid">
      {books.map((b) => {
        const i = info(b)
        return (
          <li key={b.id} className="relative" data-testid="cover-card" data-kind={b.kind ?? 'pdf'}>
            <button type="button" onClick={() => onOpen(b.id)} data-testid="cover-open" className="block w-full text-left active:opacity-70">
              <div className="relative">
                <BookCover book={b} fill />
                <div className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden rounded-b-lg bg-black/25" aria-hidden>
                  <div className="h-full bg-forest" style={{ width: `${i.pct}%` }} />
                </div>
              </div>
              <span className="mt-1.5 line-clamp-2 break-words text-[13px] font-bold leading-tight">{b.title}</span>
              <span className="mt-0.5 block truncate text-[11.5px] text-neutral-500" data-testid="cover-status">
                {i.started ? i.text : '아직 안 읽음'}
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => onMenu(b, e.currentTarget.getBoundingClientRect())}
              aria-label={`${b.title} 더 보기`}
              aria-haspopup="menu"
              data-testid="cover-menu"
              className="absolute right-1 top-1 rounded-full bg-black/45 p-1 text-white"
            >
              <MoreHorizontal size={16} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** 책장 보기: 책등이 서 있는 책장. 책등을 누르면 책이 살짝 올라오고 아래에 읽기 정보가 나온다. */
export function Shelf({ books, info, onOpen, onMenu }: { books: BookMeta[]; info: (b: BookMeta) => Info; onOpen: (id: string) => void; onMenu: MenuAt }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(340)
  const [sel, setSel] = useState<string | null>(null)

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    setWidth(el.clientWidth || 340)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 340))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (sel && !books.some((b) => b.id === sel)) setSel(null)
  }, [books, sel])

  const dims = (b: BookMeta) => {
    const pages = b.kind === 'text' ? 4 : Math.max(1, b.pdfPages ?? b.pageCount)
    const w = b.kind === 'text' ? 30 : Math.round(Math.min(46, Math.max(30, 28 + Math.sqrt(pages) * 1.6)))
    const h = (b.kind === 'text' ? 128 : 150) + (hash(b.id) % 5) * 7
    return { w, h }
  }
  // 한 칸(책장 한 단)에 들어가는 만큼 끊어 단마다 선반을 깐다
  const rows: BookMeta[][] = []
  let cur: BookMeta[] = []
  let used = 0
  const GAP = 3
  const inner = Math.max(120, width - 24)
  for (const b of books) {
    const w = dims(b).w
    if (cur.length && used + w + GAP > inner) {
      rows.push(cur)
      cur = []
      used = 0
    }
    cur.push(b)
    used += w + GAP
  }
  if (cur.length) rows.push(cur)

  const picked = books.find((b) => b.id === sel)
  return (
    <div ref={wrap} data-testid="shelf">
      <div className="rounded-2xl border border-[#d9c9a6] bg-[#f3ead6] px-3 pb-2 pt-3">
        {rows.map((row, ri) => (
          <div key={ri} className="relative">
            <div className="flex items-end" style={{ gap: GAP, height: 190 }} data-testid="shelf-row">
              {row.map((b) => {
                const { w, h } = dims(b)
                const c = b.kind === 'text' ? PAPER : SPINES[hash(b.id) % SPINES.length]
                const i = info(b)
                const on = sel === b.id
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSel(on ? null : b.id)}
                    aria-label={`${b.title}`}
                    aria-pressed={on}
                    data-testid="spine"
                    data-kind={b.kind ?? 'pdf'}
                    className="relative flex-none overflow-hidden rounded-[3px] shadow-[inset_-3px_0_4px_rgba(0,0,0,0.18),inset_2px_0_2px_rgba(255,255,255,0.15)] transition-transform"
                    style={{ width: w, height: h, background: c.bg, color: c.fg, transform: on ? 'translateY(-12px)' : undefined }}
                  >
                    {/* 아직 안 읽은 윗부분은 밝게, 읽은 만큼은 아래에서 진한 색으로 */}
                    <span className="absolute inset-x-0 top-0 bg-white/25" style={{ height: `${100 - i.pct}%` }} aria-hidden />
                    <span className="absolute inset-x-1 top-2 h-px bg-current opacity-50" aria-hidden />
                    <span className="absolute inset-x-1 top-3 h-px bg-current opacity-30" aria-hidden />
                    <span className="absolute inset-0 flex items-center justify-center px-0.5 py-5">
                      <span className="line-clamp-2 max-h-full overflow-hidden text-[11.5px] font-bold leading-tight" style={{ writingMode: 'vertical-rl' }}>
                        {b.title}
                      </span>
                    </span>
                    {i.started && i.pct >= 100 && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-current" aria-hidden />}
                  </button>
                )
              })}
            </div>
            <div className="-mx-3 h-2.5 rounded-sm bg-gradient-to-b from-[#b89a68] to-[#9a7c4d] shadow-[0_2px_3px_rgba(0,0,0,0.18)]" aria-hidden />
          </div>
        ))}
      </div>
      {picked ? (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-paper p-2.5" data-testid="shelf-pick">
          <BookCover book={picked} small />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 break-words text-[15px] font-bold leading-snug">{picked.title}</p>
            <p className="mt-0.5 text-xs text-neutral-500">{info(picked).started ? info(picked).text : '아직 안 읽음'}</p>
          </div>
          <button type="button" onClick={(e) => onMenu(picked, e.currentTarget.getBoundingClientRect())} aria-label={`${picked.title} 더 보기`} aria-haspopup="menu" data-testid="shelf-menu" className="flex-none rounded-lg p-1.5 text-neutral-400">
            <MoreHorizontal size={20} />
          </button>
          <button type="button" onClick={() => onOpen(picked.id)} data-testid="shelf-open" className="flex-none rounded-xl bg-forest px-3.5 py-2 text-sm font-semibold text-white">
            {info(picked).label}
          </button>
        </div>
      ) : (
        <p className="mt-2 text-center text-xs text-neutral-400">책등을 누르면 책을 꺼내 볼 수 있어요</p>
      )}
    </div>
  )
}
