// 쪽들을 위아래로 이어 붙여 스크롤하는 공용 틀(PDF 원본 보기 · 사진 원본 보기가 같이 쓴다).
// 화면 근처 쪽만 「보임」으로 알려 줘서(멀어지면 내용을 지움) 메모리를 아낀다. 탭 → 단어 찾기, 스크롤 → 카드 닫기, 현재 쪽 · 쪽 이동 · 확대도 여기서 처리.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { sentenceWithIndex, wordAtPoint, type TappedWord } from '../lib/wordAt'

const GAP = 8
const SIDE = 8
const TAP_MAX_MOVE = 10

export interface PageCtx {
  visible: boolean
  /** 쪽 원래 크기 대비 화면에 그려지는 배율 */
  s: number
  cssW: number
  cssH: number
}

interface Props {
  /** 각 쪽의 원래 크기(PDF는 pt, 사진은 픽셀) */
  sizes: { w: number; h: number }[]
  zoom: number
  initialPage: number
  jump: { page: number; n: number } | null
  onPage: (page: number) => void
  /** 단어를 눌렀으면 그 단어, 빈 곳을 눌렀으면 null */
  onTap: (hit: TappedWord | null) => void
  onScrollStart: () => void
  renderPage: (index: number, ctx: PageCtx) => ReactNode
  testId?: string
}

/** 글자 조각(줄 단위)이 속한 글자 층 전체에서, 누른 단어가 든 문장을 구한다 */
function layerSentence(node: Text, start: number, end: number): { sentence: string; index: number } | undefined {
  const layer = node.parentElement?.closest('.textLayer')
  if (!layer) return undefined
  // 사진 글자 층은 줄마다 높이가 조금씩 달라서 기준을 더 넉넉히 한다(제목만 걸러내도록)
  const ratio = layer.hasAttribute('data-ocr') ? 1.45 : 1.2
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  let text = ''
  let off = -1
  let prevSize = 0
  let n: Node | null
  while ((n = walker.nextNode())) {
    const t = n.textContent ?? ''
    // 글자 크기가 크게 달라지는 곳(제목 ↔ 본문)은 문장 경계로 본다
    const size = Number(/([\d.]+)px/.exec((n.parentElement as HTMLElement | null)?.style.fontSize ?? '')?.[1] ?? 0)
    if (prevSize && size && (size > prevSize * ratio || size < prevSize / ratio)) text += ' '
    if (size) prevSize = size
    if (text && !/\s$/.test(text) && !/^\s/.test(t) && !text.endsWith(' ')) text += ' '
    if (n === node) off = text.length
    text += t
  }
  if (off < 0) return undefined
  const r = sentenceWithIndex(text, off + start, off + end)
  return { sentence: r.sentence, index: r.index }
}

export default function PageScroller({ sizes, zoom, initialPage, jump, onPage, onTap, onScrollStart, renderPage, testId }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [vis, setVis] = useState<Set<number>>(() => new Set())
  const curRef = useRef(initialPage)
  const restored = useRef(false)
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  const topsRef = useRef<number[]>([])
  const cbs = useRef({ onPage, onTap, onScrollStart })
  cbs.current = { onPage, onTap, onScrollStart }

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  // 쪽 배치: 모든 쪽을 화면 폭(× 확대)에 맞춘다
  const layout = useMemo(() => {
    if (width < 50 || !sizes.length) return null
    const fit = Math.max(40, width - SIDE * 2) * zoom
    const tops: number[] = []
    let y = SIDE
    const pages = sizes.map((sz) => {
      const s = fit / sz.w
      const cssH = sz.h * s
      tops.push(y)
      y += cssH + GAP
      return { s, cssW: fit, cssH }
    })
    return { pages, tops }
  }, [sizes, width, zoom])
  topsRef.current = layout?.tops ?? []
  const hasLayout = layout !== null

  // 보이는 쪽 근처만 「보임」
  useEffect(() => {
    const root = scrollRef.current
    if (!root || !sizes.length || !hasLayout) return // 쪽이 실제로 그려진 뒤에 감시를 시작한다
    const io = new IntersectionObserver(
      (entries) =>
        setVis((prev) => {
          const next = new Set(prev)
          for (const e of entries) {
            const i = Number((e.target as HTMLElement).dataset.page)
            if (e.isIntersecting) next.add(i)
            else next.delete(i)
          }
          return next
        }),
      { root, rootMargin: '120% 0px' },
    )
    root.querySelectorAll('[data-page]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [sizes, hasLayout])

  // 처음 열 때 읽던 쪽으로
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !layout || restored.current) return
    restored.current = true
    el.scrollTop = (layout.tops[Math.min(initialPage, layout.tops.length - 1)] ?? SIDE) - SIDE
    curRef.current = initialPage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])

  // 확대 · 축소 · 화면 회전 뒤에도 보던 쪽을 유지
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !restored.current) return
    el.scrollTop = (topsRef.current[curRef.current] ?? SIDE) - SIDE
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, width])

  // 쪽 이동 명령(슬라이더 · 방향키)
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !jump || !layout) return
    curRef.current = jump.page
    el.scrollTo({ top: (layout.tops[jump.page] ?? SIDE) - SIDE })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.n])

  const raf = useRef(0)
  const onScroll = () => {
    cbs.current.onScrollStart()
    if (raf.current) return
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      const el = scrollRef.current
      const tops = topsRef.current
      if (!el || !tops.length) return
      const y = el.scrollTop + el.clientHeight * 0.35
      let lo = 0
      let hi = tops.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (tops[mid] <= y) lo = mid
        else hi = mid - 1
      }
      if (lo !== curRef.current) {
        curRef.current = lo
        cbs.current.onPage(lo)
      }
    })
  }

  // 탭: 누르고 거의 움직이지 않고 뗐을 때만. 스크롤이 시작되면 브라우저가 pointercancel을 보내므로 쓸어 넘기다 단어가 눌리지 않는다.
  const onPointerDown = (e: React.PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY, t: Date.now() }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = down.current
    down.current = null
    if (!d) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_MAX_MOVE || Date.now() - d.t > 450) return
    const el = scrollRef.current
    cbs.current.onTap(el ? wordAtPoint(e.clientX, e.clientY, el, layerSentence) : null)
  }

  return (
    <div
      ref={scrollRef}
      data-testid={testId ?? 'pdfview'}
      className="absolute inset-0 overflow-auto bg-neutral-200"
      style={{ touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
      onScroll={onScroll}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (down.current = null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {!layout && <p className="p-6 text-center text-neutral-500">여는 중…</p>}
      {layout && (
        <div className="flex flex-col items-center" style={{ gap: GAP, padding: SIDE, width: 'max-content', minWidth: '100%' }}>
          {layout.pages.map((pg, i) => (
            <div
              key={i}
              data-page={i}
              className="relative flex-none bg-paper shadow"
              style={{ width: pg.cssW, height: pg.cssH, ['--scale-factor' as string]: pg.s }}
            >
              {renderPage(i, { visible: vis.has(i), s: pg.s, cssW: pg.cssW, cssH: pg.cssH })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
