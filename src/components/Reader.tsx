import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, Minus, Plus, Settings } from 'lucide-react'
import { getBook, getFile, getImages, getText, patchBook, saveFile } from '../lib/db'
import type { BookMeta, ImagePage, Paragraph, WordLoc } from '../lib/types'
import { findPhrasal, type PhrasalMatch } from '../lib/phrasal'
import { wordAtPoint, type TappedWord } from '../lib/wordAt'
import ImageView from './ImageView'
import PdfView from './PdfView'
import WordCard from './WordCard'
import SettingsDialog from './SettingsDialog'

const FS_KEY = 'reader-font-size'
const FS_MIN = 14
const FS_MAX = 30
const PX = 22 // 좌우 여백
const PY = 18 // 위아래 여백

const ZOOM_KEY = 'reader-pdf-zoom'
const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3]

function readZoom(): number {
  try {
    const v = Number(localStorage.getItem(ZOOM_KEY))
    if (ZOOMS.includes(v)) return v
  } catch {
    /* 기본값 */
  }
  return 1
}

type Mode = 'orig' | 'reflow'

function readFs(): number {
  try {
    const v = Number(localStorage.getItem(FS_KEY))
    if (v >= FS_MIN && v <= FS_MAX) return v
  } catch {
    /* 저장소를 못 쓰면 기본값 */
  }
  return 19
}

export default function Reader({ bookId, at, onClose }: { bookId: string; at?: WordLoc; onClose: () => void }) {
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
  // 원본 PDF 보기
  const [mode, setMode] = useState<Mode>('reflow')
  const [fileBuf, setFileBuf] = useState<ArrayBuffer | null>(null)
  const [imgPages, setImgPages] = useState<ImagePage[] | null>(null)
  const [pdfPage, setPdfPage] = useState(0)
  const [pdfTotal, setPdfTotal] = useState(0)
  const [pdfError, setPdfError] = useState('')
  const [zoom, setZoom] = useState(readZoom)
  const [jump, setJump] = useState<{ page: number; n: number } | null>(null)
  const [initialPdfPage, setInitialPdfPage] = useState(0)
  const [sel, setSel] = useState<(TappedWord & { place: 'top' | 'bottom'; maxHeight: number; loc?: WordLoc; phrase?: PhrasalMatch | null; box: { l: number; t: number; w: number; h: number }[] }) | null>(null)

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
    void Promise.all([getBook(bookId), getText(bookId), getFile(bookId).catch(() => undefined), getImages(bookId).catch(() => undefined)]).then(([m, t, f, imgs]) => {
      if (!alive) return
      if (!m || !t) {
        setMissing(true)
        return
      }
      anchorRef.current = m.lastPara
      metaRef.current = m
      setMeta(m)
      setParas(t)
      if (m.kind === 'text') {
        setMode('reflow') // 붙여넣은 글: 원본이 없다
      } else if (m.kind === 'images' && imgs) {
        setImgPages(imgs)
        setMode(m.mode ?? 'orig') // 사진 책: 사진 그대로 보기가 기본
      } else if (f) {
        setFileBuf(f)
        setMode(m.mode ?? 'orig') // 원본이 있으면 원본으로 열기
      } else {
        setMode(m.mode === 'orig' ? 'orig' : 'reflow') // 원본을 쓰던 책인데 파일이 없으면 다시 연결하도록 안내
      }
      setPdfPage(m.pdfPage ?? 0)
      setInitialPdfPage(m.pdfPage ?? 0)
      // 단어장의 「원문 보기」로 열린 경우: 단어를 눌렀던 자리로
      if (at?.mode === 'orig' && m.kind !== 'text') {
        setMode('orig')
        setPdfPage(at.page)
        setInitialPdfPage(at.page)
      } else if (at?.mode === 'reflow' || m.kind === 'text') {
        setMode('reflow')
        if (at?.mode === 'reflow') {
          anchorRef.current = at.para
          metaRef.current = { ...m, lastSig: undefined }
        } // 예전 쪽 번호가 아니라 문단 위치로 찾아가도록
      }
    })
    return () => {
      alive = false
    }
  }, [bookId, at])

  // 읽기 영역 크기 감시
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [meta, mode])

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
  }, [paras, W, H, fs, mode])

  // 지금 쪽의 첫 문단을 기억하고, 읽던 자리를 저장한다.
  useEffect(() => {
    if (mode !== 'reflow' || !ready || !paras) return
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
  }, [page, pageCount, ready, paras, bookId, step, mode])

  // 원본 보기: 읽던 쪽 저장
  useEffect(() => {
    if (mode !== 'orig' || !pdfTotal) return
    const t = window.setTimeout(() => {
      void patchBook(bookId, { mode: 'orig', pdfPage, pdfPages: pdfTotal, updatedAt: Date.now() })
    }, 400)
    return () => window.clearTimeout(t)
  }, [mode, pdfPage, pdfTotal, bookId])

  useEffect(() => {
    setSel(null)
  }, [page, fs, W, H])

  const goTo = useCallback(
    (p: number) => setPage((cur) => Math.max(0, Math.min(pageCount - 1, Number.isFinite(p) ? p : cur))),
    [pageCount],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const next = e.key === 'ArrowRight' || e.key === 'PageDown'
      const prev = e.key === 'ArrowLeft' || e.key === 'PageUp'
      if (!next && !prev) return
      if (mode === 'orig') goPdf(pdfPage + (next ? 1 : -1))
      else goTo(page + (next ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo, page, mode, pdfPage, pdfTotal])

  const goPdf = (p: number) => {
    if (!pdfTotal) return
    const next = Math.max(0, Math.min(pdfTotal - 1, p))
    setPdfPage(next)
    setJump((j) => ({ page: next, n: (j?.n ?? 0) + 1 }))
  }

  const changeZoom = (dir: 1 | -1) => {
    const i = ZOOMS.indexOf(zoom)
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))]
    setZoom(next)
    setSel(null)
    try {
      localStorage.setItem(ZOOM_KEY, String(next))
    } catch {
      /* 무시 */
    }
  }

  const switchMode = () => {
    const next: Mode = mode === 'orig' ? 'reflow' : 'orig'
    setSel(null)
    setMode(next)
    void patchBook(bookId, { mode: next })
  }

  const attachFile = async (file: File) => {
    setPdfError('')
    try {
      const buf = await file.arrayBuffer()
      await saveFile(bookId, buf)
      await patchBook(bookId, { hasFile: true, mode: 'orig' })
      setFileBuf(buf)
      setMode('orig')
    } catch {
      setPdfError('파일을 저장하지 못했어요. 저장 공간이 부족할 수 있어요.')
    }
  }

  const changeFs = (d: number) => {
    const next = Math.max(FS_MIN, Math.min(FS_MAX, fs + d))
    setFs(next)
    try {
      localStorage.setItem(FS_KEY, String(next))
    } catch {
      /* 무시 */
    }
  }

  // 누른 단어 → 뜻 카드(누른 단어를 가리지 않게 위 · 아래 중 넓은 쪽에, 그 공간만큼)
  const showWord = (hit: TappedWord) => {
    const view = viewRef.current
    if (!view) return
    const vr = view.getBoundingClientRect()
    // 구동사: 누른 단어가 문장 속 구동사(gave up · turn the light off)의 일부인지 알아본다
    const phrase = findPhrasal(hit.sentence, hit.index)
    // 노란 표시: 구동사면 구 전체(목적어는 빼고 동사 · 불변사)를 칠한다. 문장이 한 글자 노드 안에 있는 재배열 보기에서만 가능.
    let rects = hit.rects
    if (phrase && hit.sentenceStart !== undefined) {
      const spans = phrase.gapped ? phrase.parts : [{ start: phrase.start, end: phrase.end }]
      const all: { left: number; top: number; width: number; height: number }[] = []
      try {
        for (const sp of spans) {
          const range = document.createRange()
          range.setStart(hit.node, hit.sentenceStart + sp.start)
          range.setEnd(hit.node, hit.sentenceStart + sp.end)
          for (const r of Array.from(range.getClientRects())) all.push({ left: r.left, top: r.top, width: r.width, height: r.height })
        }
      } catch {
        /* 범위를 못 잡으면 누른 단어만 칠한다 */
      }
      if (all.length) rects = all
    }
    const top = Math.min(...rects.map((q) => q.top)) - vr.top
    const bottom = Math.max(...rects.map((q) => q.top + q.height)) - vr.top
    const below = vr.height - bottom - 16
    const above = top - 16
    const place = below >= above ? 'bottom' : 'top'
    const room = place === 'bottom' ? below : above
    // 책 안에서의 위치(원문 보기용): 원본은 PDF 쪽, 재배열은 문단 번호
    const el = hit.node.parentElement
    const pageEl = el?.closest<HTMLElement>('[data-page]')
    const paraEl = el?.closest<HTMLElement>('[data-i]')
    const loc: WordLoc | undefined = pageEl
      ? { mode: 'orig', page: Number(pageEl.dataset.page) }
      : paraEl
        ? { mode: 'reflow', para: Number(paraEl.dataset.i) }
        : undefined
    setSel({
      ...hit,
      loc,
      phrase,
      place,
      maxHeight: Math.round(Math.max(200, Math.min(room, vr.height * 0.75))),
      box: rects.map((r) => ({ l: r.left - vr.left, t: r.top - vr.top, w: r.width, h: r.height })),
    })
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
    const strip = stripRef.current
    const hit = strip ? wordAtPoint(e.clientX, e.clientY, strip) : null
    if (hit) {
      showWord(hit)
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
    <div className="fixed inset-0 flex flex-col bg-sky px-1.5">
      {/* 플래너 색인 탭처럼: 뒤로 · 제목 탭(수첩 겉틀과 이어짐) · 도구 */}
      <header className="flex flex-none items-end gap-1.5 pl-1" style={{ paddingTop: 'calc(var(--safe-top) + 8px)' }}>
        <button type="button" onClick={onClose} aria-label="서재로" className="mb-1 flex-none rounded-full bg-tab p-1.5 text-forest active:brightness-95">
          <ChevronLeft size={22} />
        </button>
        <h1 className="min-w-0 flex-1 truncate rounded-t-xl bg-forest px-4 pb-2 pt-2.5 text-[15px] font-bold text-white">{meta?.title ?? ''}</h1>
        {meta?.kind !== 'text' && (
          <button
            type="button"
            onClick={switchMode}
            aria-label={mode === 'orig' ? '글자만 화면에 맞게 다시 짜서 보기로 바꾸기' : '원본 모양 그대로 보기로 바꾸기'}
            data-testid="modebtn"
            className="mb-1 flex-none rounded-full bg-tab px-3 py-1.5 text-xs font-bold text-forest active:brightness-95"
          >
            {mode === 'orig' ? '원본' : '재배열'}
          </button>
        )}
        <div className="mb-1 flex flex-none items-center rounded-full bg-tab">
          <button
            type="button"
            onClick={() => (mode === 'orig' ? changeZoom(-1) : changeFs(-1))}
            disabled={mode === 'orig' ? zoom <= ZOOMS[0] : fs <= FS_MIN}
            aria-label={mode === 'orig' ? '축소' : '글자 작게'}
            className="rounded-full p-1.5 text-forest active:brightness-90 disabled:opacity-30"
          >
            <Minus size={18} />
          </button>
          <span className="w-9 text-center text-xs font-semibold text-forest/80" aria-hidden data-testid="sizelabel">
            {mode === 'orig' ? `${Math.round(zoom * 100)}%` : fs}
          </span>
          <button
            type="button"
            onClick={() => (mode === 'orig' ? changeZoom(1) : changeFs(1))}
            disabled={mode === 'orig' ? zoom >= ZOOMS[ZOOMS.length - 1] : fs >= FS_MAX}
            aria-label={mode === 'orig' ? '확대' : '글자 크게'}
            className="rounded-full p-1.5 text-forest active:brightness-90 disabled:opacity-30"
          >
            <Plus size={18} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          aria-label="설정"
          className="mb-1 flex-none rounded-full bg-tab p-1.5 text-forest active:brightness-95"
        >
          <Settings size={18} />
        </button>
      </header>

      {/* 수첩 겉틀 + 크림색 종이(읽는 자리) */}
      <div className="flex min-h-0 flex-1 flex-col rounded-3xl rounded-tl-md bg-forest p-1.5 shadow-[0_6px_16px_rgba(30,60,80,0.25)]">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-paper">

      {mode === 'orig' ? (
        <div key="orig" ref={viewRef} className="relative min-h-0 flex-1 overflow-hidden">
          {meta?.kind === 'images' && imgPages ? (
            <>
              <ImageView
                pages={imgPages}
                zoom={zoom}
                initialPage={initialPdfPage}
                jump={jump}
                onLoaded={setPdfTotal}
                onPage={setPdfPage}
                onTap={(hit) => (hit ? showWord(hit) : sel ? setSel(null) : undefined)}
                onScrollStart={() => setSel(null)}
              />
              {sel?.box.map((b, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
                  style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
                />
              ))}
            </>
          ) : fileBuf ? (
            <>
              <PdfView
                data={fileBuf}
                zoom={zoom}
                initialPage={initialPdfPage}
                jump={jump}
                onLoaded={setPdfTotal}
                onPage={(p) => {
                  setPdfPage(p)
                }}
                onTap={(hit) => (hit ? showWord(hit) : sel ? setSel(null) : undefined)}
                onScrollStart={() => setSel(null)}
                onError={setPdfError}
              />
              {sel?.box.map((b, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="pointer-events-none absolute z-10 rounded bg-yellow-300/60 mix-blend-multiply"
                  style={{ left: b.l - 2, top: b.t, width: b.w + 4, height: b.h }}
                />
              ))}
              {pdfError && <p className="absolute inset-x-4 top-4 z-10 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{pdfError}</p>}
            </>
          ) : meta?.kind === 'images' ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center" data-testid="noimages">
              <p className="text-lg font-bold">{meta && !imgPages ? '사진을 불러오는 중…' : '사진 원본을 찾을 수 없어요'}</p>
              <button type="button" onClick={switchMode} className="text-sm font-semibold text-forest underline">
                글자만 다시 짠 화면으로 읽기
              </button>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center" data-testid="attach">
              <p className="text-lg font-bold">PDF 원본이 이 기기에 없어요</p>
              <p className="text-sm leading-relaxed text-neutral-600">
                원본 모양 그대로 보려면 이 책을 올릴 때 쓴 PDF 파일을 다시 선택해 주세요.
                <br />
                읽던 기록과 단어장은 그대로 유지돼요.
              </p>
              <label className="mt-1 cursor-pointer rounded-2xl bg-forest px-6 py-3 font-bold text-white">
                PDF 파일 선택
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void attachFile(f)
                  }}
                />
              </label>
              <button type="button" onClick={switchMode} className="text-sm font-semibold text-forest underline">
                글자만 다시 짠 화면으로 계속 읽기
              </button>
              {pdfError && <p className="text-sm text-red-700">{pdfError}</p>}
            </div>
          )}
        </div>
      ) : (
      <div
        key="reflow"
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
      )}
        </div>
      </div>

      {sel && (
        <WordCard
          word={sel.word}
          sentence={sel.sentence}
          place={sel.place}
          bookId={bookId}
          bookTitle={meta?.title ?? ''}
          loc={sel.loc}
          phrase={sel.phrase}
          maxHeight={sel.maxHeight}
          settingsRev={settingsRev}
          onOpenSettings={() => setShowSettings(true)}
          onClose={() => setSel(null)}
        />
      )}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} onSaved={() => setSettingsRev((n) => n + 1)} />}

      <footer className="flex flex-none items-center gap-3 px-3" style={{ paddingBottom: 'var(--safe-bottom)', height: 'calc(50px + var(--safe-bottom))' }}>
        <input
          type="range"
          min={1}
          max={Math.max(1, mode === 'orig' ? pdfTotal : pageCount)}
          value={Math.min((mode === 'orig' ? pdfPage : page) + 1, Math.max(1, mode === 'orig' ? pdfTotal : pageCount))}
          onChange={(e) => (mode === 'orig' ? goPdf(Number(e.target.value) - 1) : goTo(Number(e.target.value) - 1))}
          aria-label="쪽 이동"
          className="h-6 min-w-0 flex-1 accent-[#2d4a5b]"
        />
        <span className="w-24 flex-none rounded-full bg-tab py-1 text-center text-sm font-bold tabular-nums text-forest" data-testid="pageinfo">
          {(mode === 'orig' ? pdfPage : page) + 1} / {mode === 'orig' ? Math.max(1, pdfTotal) : pageCount}쪽
        </span>
      </footer>
    </div>
  )
}
