import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, Minus, Plus, Settings } from 'lucide-react'
import { getBook, getText, patchBook } from '../lib/db'
import type { BookMeta, Paragraph } from '../lib/types'
import { wordAtPoint, type TappedWord } from '../lib/wordAt'
import WordCard from './WordCard'
import SettingsDialog from './SettingsDialog'

const FS_KEY = 'reader-font-size'
const FS_MIN = 14
const FS_MAX = 30
const PX = 22 // 좌우 여백
const PY = 18 // 위아래 여백

function readFs(): number {
  try {
    const v = Number(localStorage.getItem(FS_KEY))
    if (v >= FS_MIN && v <= FS_MAX) return v
  } catch {
    /* 저장소를 못 쓰면 기본값 */
  }
  return 19
}

export default function Reader({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const [meta, setMeta] = useState<BookMeta | null>(null)
  const [paras, setParas] = useState<Paragraph[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [fs, setFs] = useState(readFs)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [ready, setReady] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [settingsRev, setSettingsRev] = useState(0)
  const [drag, setDrag] = useState<number | null>(null)
  const [sel, setSel] = useState<(TappedWord & { place: 'top' | 'bottom'; maxHeight: number; box: { l: number; t: number; w: number; h: number }[] }) | null>(null)

  const viewRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef(0)
  const sigRef = useRef('')
  const metaRef = useRef<BookMeta | null>(null)
  const pointer = useRef<{ x: number; y: number; t: number; id: number; maxMove: number } | null>(null)

  const W = Math.max(0, size.w - PX * 2)
  const H = Math.max(0, size.h - PY * 2)
  const G = PX * 2
  const step = W + G

  // 책 불러오기
  useEffect(() => {
    let alive = true
    void Promise.all([getBook(bookId), getText(bookId)]).then(([m, t]) => {
      if (!alive) return
      if (!m || !t) {
        setMissing(true)
        return
      }
      anchorRef.current = m.lastPara
      metaRef.current = m
      setMeta(m)
      setParas(t)
    })
    return () => {
      alive = false
    }
  }, [bookId])

  // 읽기 영역 크기 감시
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [meta])

  // 쪽 나누기: 글 · 화면 · 글자 크기가 바뀔 때마다 다시 센다. 읽던 자리(문단)로 돌아온다.
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!strip || !paras || W < 50 || H < 50) return
    const total = Math.max(1, Math.round((strip.scrollWidth + G) / step))
    setPageCount(total)
    const sig = `${W}x${H}@${fs}`
    sigRef.current = sig
    const m = metaRef.current
    let p = 0
    if (!ready && m?.lastSig === sig) {
      p = Math.min(total - 1, m.lastPage)
    } else {
      const el = strip.querySelector<HTMLElement>(`[data-i="${anchorRef.current}"]`)
      if (el) p = Math.min(total - 1, Math.max(0, Math.floor((el.offsetLeft + 1) / step)))
    }
    setPage(p)
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paras, W, H, fs])

  // 지금 쪽의 첫 문단을 기억하고, 읽던 자리를 저장한다.
  useEffect(() => {
    if (!ready || !paras) return
    const strip = stripRef.current
    if (strip) {
      const kids = strip.children
      let found = 0
      for (let i = 0; i < kids.length; i++) {
        const start = Math.floor(((kids[i] as HTMLElement).offsetLeft + 1) / step)
        if (start > page) break
        found = i
      }
      anchorRef.current = found
    }
    const t = window.setTimeout(() => {
      void patchBook(bookId, {
        lastPage: page,
        lastPara: anchorRef.current,
        lastSig: sigRef.current,
        pageCount,
        pageCountExact: true,
        updatedAt: Date.now(),
      })
    }, 400)
    return () => window.clearTimeout(t)
  }, [page, pageCount, ready, paras, bookId, step])

  useEffect(() => {
    setSel(null)
  }, [page, fs, W, H])

  const goTo = useCallback(
    (p: number) => setPage((cur) => Math.max(0, Math.min(pageCount - 1, Number.isFinite(p) ? p : cur))),
    [pageCount],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goTo(page + 1)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goTo(page - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo, page])

  const changeFs = (d: number) => {
    const next = Math.max(FS_MIN, Math.min(FS_MAX, fs + d))
    setFs(next)
    try {
      localStorage.setItem(FS_KEY, String(next))
    } catch {
      /* 무시 */
    }
  }

  // 손가락 제스처 판정
  //  - 쓸기(스와이프): 가로로 충분히 움직였거나, 짧아도 빠르면 쪽 넘기기
  //  - 탭: 시작 후 거의 움직이지 않았을 때만(도중에 조금이라도 움직였으면 끝 위치가 제자리여도 탭이 아님)
  //  - 그 사이(애매한 움직임)는 아무 일도 하지 않는다 → 쓸다가 단어가 선택되는 일이 없다
  const SWIPE_MIN = 32
  const SWIPE_FAST_MIN = 18
  const SWIPE_FAST_SPEED = 0.35 // px/ms
  const TAP_MAX_MOVE = 10

  const onDown = (e: React.PointerEvent) => {
    pointer.current = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, maxMove: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const p = pointer.current
    if (!p || p.id !== e.pointerId) return
    const rawDx = e.clientX - p.x
    const dy = e.clientY - p.y
    p.maxMove = Math.max(p.maxMove, Math.hypot(rawDx, dy))
    let dx = rawDx
    if ((page === 0 && dx > 0) || (page >= pageCount - 1 && dx < 0)) dx *= 0.3
    // 가로로 움직일 때만 페이지가 손가락을 따라온다
    if (Math.abs(rawDx) > 6 && Math.abs(rawDx) > Math.abs(dy) * 0.8) setDrag(dx)
  }
  // 터치 이벤트로도 움직임을 기록(일부 기기에서 포인터 이동 신호가 드물게 오는 경우 대비)
  const onTouchMove = (e: React.TouchEvent) => {
    const p = pointer.current
    const t = e.touches[0]
    if (!p || !t) return
    p.maxMove = Math.max(p.maxMove, Math.hypot(t.clientX - p.x, t.clientY - p.y))
  }
  const cancelGesture = () => {
    pointer.current = null
    setDrag(null)
  }
  const onUp = (e: React.PointerEvent) => {
    const p = pointer.current
    pointer.current = null
    if (!p || p.id !== e.pointerId) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    const dt = Math.max(1, Date.now() - p.t)
    const move = Math.max(p.maxMove, Math.hypot(dx, dy))
    setDrag(null)
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.2
    const swipe = horizontal && (Math.abs(dx) >= SWIPE_MIN || (Math.abs(dx) >= SWIPE_FAST_MIN && Math.abs(dx) / dt >= SWIPE_FAST_SPEED))
    if (swipe) {
      goTo(page + (dx < 0 ? 1 : -1))
      return
    }
    if (move > TAP_MAX_MOVE || dt > 450) return // 쓰다 만 제스처 · 길게 누름: 아무것도 하지 않는다
    // 탭: 단어를 누르면 뜻 카드, 빈 곳을 누르면 카드 닫기 → (카드가 없을 때만) 왼쪽 · 오른쪽을 눌러 쪽 넘기기
    const view = viewRef.current
    const strip = stripRef.current
    const hit = strip ? wordAtPoint(e.clientX, e.clientY, strip) : null
    if (hit && view) {
      const vr = view.getBoundingClientRect()
      // 누른 단어(여러 줄에 걸칠 수 있음)의 위 · 아래 중 넓은 쪽에 카드를 둔다
      const top = Math.min(...hit.rects.map((q) => q.top)) - vr.top
      const bottom = Math.max(...hit.rects.map((q) => q.top + q.height)) - vr.top
      const below = vr.height - bottom - 16
      const above = top - 16
      const place = below >= above ? 'bottom' : 'top'
      const room = place === 'bottom' ? below : above
      setSel({
        ...hit,
        place,
        maxHeight: Math.round(Math.max(200, Math.min(room, vr.height * 0.75))),
        box: hit.rects.map((r) => ({ l: r.left - vr.left, t: r.top - vr.top, w: r.width, h: r.height })),
      })
    } else if (sel) {
      setSel(null)
    } else {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const rel = (e.clientX - rect.left) / rect.width
      if (rel < 0.4) goTo(page - 1)
      else if (rel > 0.6) goTo(page + 1)
    }
  }

  if (missing) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-semibold">책을 찾을 수 없어요.</p>
        <button type="button" onClick={onClose} className="rounded-2xl bg-forest px-5 py-3 font-semibold text-white">
          서재로
        </button>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-paper">
      <header
        className="flex flex-none items-center gap-1 border-b border-neutral-200 bg-white px-2"
        style={{ paddingTop: 'var(--safe-top)', height: 'calc(52px + var(--safe-top))' }}
      >
        <button type="button" onClick={onClose} aria-label="서재로" className="rounded-xl p-2.5 text-forest active:bg-neutral-100">
          <ChevronLeft size={24} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-bold">{meta?.title ?? ''}</h1>
        <button
          type="button"
          onClick={() => changeFs(-1)}
          disabled={fs <= FS_MIN}
          aria-label="글자 작게"
          className="rounded-xl p-2.5 text-forest active:bg-neutral-100 disabled:opacity-30"
        >
          <Minus size={20} />
        </button>
        <span className="w-6 text-center text-xs text-neutral-400" aria-hidden>
          {fs}
        </span>
        <button
          type="button"
          onClick={() => changeFs(1)}
          disabled={fs >= FS_MAX}
          aria-label="글자 크게"
          className="rounded-xl p-2.5 text-forest active:bg-neutral-100 disabled:opacity-30"
        >
          <Plus size={20} />
        </button>
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="설정"
          className="rounded-xl p-2.5 text-forest active:bg-neutral-100"
        >
          <Settings size={20} />
        </button>
      </header>

      <div
        ref={viewRef}
        className="relative min-h-0 flex-1 select-none overflow-hidden"
        style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onTouchMove={onTouchMove}
        onPointerCancel={cancelGesture}
        onContextMenu={(e) => e.preventDefault()}
        onSelectCapture={(e) => e.preventDefault()}
      >
        {!paras && <p className="p-6 text-center text-neutral-400">불러오는 중…</p>}
        {sel?.box.map((b, i) => (
          <div
            key={i}
            aria-hidden
            className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
            style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
          />
        ))}
        {paras && W > 0 && (
          <div
            ref={stripRef}
            className="reader-strip absolute"
            data-testid="strip"
            style={{
              left: PX,
              top: PY,
              width: W,
              height: H,
              columnWidth: W,
              columnGap: G,
              fontSize: fs,
              opacity: ready ? 1 : 0,
              transform: `translateX(${-page * step + (drag ?? 0)}px)`,
              transition: drag === null ? 'transform 0.22s ease-out' : 'none',
              willChange: 'transform',
            }}
          >
            {paras.map((p, i) => (
              <p key={i} data-i={i} className={p.h ? 'reader-h' : undefined}>
                {p.t}
              </p>
            ))}
          </div>
        )}
      </div>

      {sel && (
        <WordCard
          word={sel.word}
          sentence={sel.sentence}
          place={sel.place}
          bookId={bookId}
          bookTitle={meta?.title ?? ''}
          maxHeight={sel.maxHeight}
          settingsRev={settingsRev}
          onOpenSettings={() => setShowSettings(true)}
          onClose={() => setSel(null)}
        />
      )}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => setSettingsRev((n) => n + 1)} />}

      <footer
        className="flex flex-none items-center gap-3 border-t border-neutral-200 bg-white px-4"
        style={{ paddingBottom: 'var(--safe-bottom)', height: 'calc(48px + var(--safe-bottom))' }}
      >
        <input
          type="range"
          min={1}
          max={Math.max(1, pageCount)}
          value={Math.min(page + 1, Math.max(1, pageCount))}
          onChange={(e) => goTo(Number(e.target.value) - 1)}
          aria-label="쪽 이동"
          className="h-6 min-w-0 flex-1 accent-[#2f4a3a]"
        />
        <span className="w-24 flex-none text-right text-sm font-semibold tabular-nums text-forest" data-testid="pageinfo">
          {page + 1} / {pageCount}쪽
        </span>
      </footer>
    </div>
  )
}
