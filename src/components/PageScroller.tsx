// 쪽을 좌우로 한 장씩 넘기는 공용 틀(PDF 원본 보기 · 사진 원본 보기가 같이 쓴다).
// 브라우저의 가로 스크롤 + 쪽 맞춤(scroll-snap)이라 손가락으로 밀면 한 쪽씩 딱 넘어간다. 확대하면 그 쪽 안에서 위아래 · 좌우로 움직일 수 있다.
// 화면 근처 쪽만 「보임」으로 알려 줘서(멀어지면 내용을 지움) 메모리를 아낀다. 탭 → 단어 찾기, 넘기기 · 스크롤 → 카드 닫기, 현재 쪽 · 쪽 이동 · 확대도 여기서 처리.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { sentenceWithIndex, wordAtPoint, type TappedWord } from '../lib/wordAt'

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
  /** true면 한 화면에 두 쪽씩(왼쪽 · 오른쪽)을 책처럼 나란히 */
  spread?: boolean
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

export default function PageScroller({ sizes, zoom, initialPage, jump, onPage, onTap, onScrollStart, spread, renderPage, testId }: Props) {
  const per = spread ? 2 : 1 // 한 화면에 보이는 쪽 수
  const scrollRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [vis, setVis] = useState<Set<number>>(() => new Set())
  const curRef = useRef(initialPage)
  const restored = useRef(false)
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  const widthRef = useRef(0)
  const cbs = useRef({ onPage, onTap, onScrollStart })
  cbs.current = { onPage, onTap, onScrollStart }

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }))
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])
  widthRef.current = box.w

  // 쪽 배치: 한 쪽이 화면에 통째로 들어오게(가로 · 세로 모두) 맞춘 뒤 확대 배율을 곱한다
  const layout = useMemo(() => {
    if (box.w < 50 || box.h < 50 || !sizes.length) return null
    const availW = Math.max(40, box.w / per - SIDE * 2)
    const availH = Math.max(40, box.h - SIDE * 2)
    return sizes.map((sz) => {
      const s = Math.min(availW / sz.w, availH / sz.h) * zoom
      return { s, cssW: sz.w * s, cssH: sz.h * s }
    })
  }, [sizes, box.w, box.h, zoom, per])
  const hasLayout = layout !== null

  // 보이는 쪽 근처(앞뒤 한 쪽)만 「보임」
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
      { root, rootMargin: '0px 120% 0px 120%' },
    )
    root.querySelectorAll('[data-page]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [sizes, hasLayout])

  // 처음 열 때 읽던 쪽으로
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !layout || restored.current) return
    restored.current = true
    const p = Math.min(initialPage, layout.length - 1)
    el.scrollLeft = Math.floor(p / per) * box.w
    curRef.current = p
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])

  // 화면 크기가 바뀌면(회전 등) 보던 쪽을 유지
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !restored.current) return
    el.scrollLeft = Math.floor(curRef.current / per) * box.w
    if (per === 2 && curRef.current % 2 === 1) {
      curRef.current -= 1 // 두 쪽 보기로 바꾸면 보던 쪽이 속한 펼침면의 왼쪽 쪽으로
      cbs.current.onPage(curRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, per])

  // 쪽 이동 명령(슬라이더 · 방향키)
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !jump || !layout) return
    const p = Math.max(0, Math.min(layout.length - 1, jump.page))
    curRef.current = p
    el.scrollTo({ left: Math.floor(p / per) * box.w })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.n])

  const raf = useRef(0)
  const onScroll = (e: React.UIEvent) => {
    cbs.current.onScrollStart()
    if (e.target !== scrollRef.current || raf.current) return // 확대한 쪽 안에서 움직이는 것은 쪽 번호와 상관없다
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      const el = scrollRef.current
      const w = widthRef.current
      if (!el || !w) return
      const idx = Math.max(0, Math.min(sizes.length - 1, Math.round(el.scrollLeft / w) * per))
      if (idx !== curRef.current) {
        curRef.current = idx
        cbs.current.onPage(idx)
      }
    })
  }

  // 탭: 누르고 거의 움직이지 않고 뗐을 때만. 스크롤이 시작되면 브라우저가 pointercancel을 보내므로 밀어 넘기다 단어가 눌리지 않는다.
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
      className="absolute inset-0 flex overflow-x-auto overflow-y-hidden bg-[color:var(--rd-desk,#e5e5e5)]"
      style={{
        touchAction: 'manipulation',
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        scrollSnapType: 'x mandatory',
        overscrollBehaviorX: 'contain',
        scrollbarWidth: 'none',
      }}
      onScrollCapture={onScroll}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (down.current = null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {!layout && <p className="w-full p-6 text-center text-neutral-500">여는 중…</p>}
      {layout &&
        layout.map((pg, i) => (
          <div
            key={i}
            data-page={i}
            data-testid="pageslot"
            className="flex h-full flex-none overflow-auto"
            style={{
              width: `${100 / per}%`,
              // 두 쪽 보기에서는 펼침면의 왼쪽 쪽에서만 멈춘다
              scrollSnapAlign: per === 1 || i % 2 === 0 ? 'start' : 'none',
              scrollSnapStop: per === 1 || i % 2 === 0 ? 'always' : 'normal',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {/* margin:auto — 쪽이 화면보다 작으면 가운데, 확대해서 크면 스크롤로 구석구석. 두 쪽 보기에서는 가운데 접히는 곳으로 모아 책처럼 */}
            <div
              className={`relative flex-none bg-[color:var(--rd-page,#fff)] shadow ${per === 2 ? '' : 'm-auto'}`}
              style={{
                width: pg.cssW,
                height: pg.cssH,
                ['--scale-factor' as string]: pg.s,
                ...(per === 2 ? { margin: i % 2 === 0 ? 'auto 0 auto auto' : 'auto auto auto 0' } : {}),
              }}
            >
              {renderPage(i, { visible: vis.has(i), s: pg.s, cssW: pg.cssW, cssH: pg.cssH })}
            </div>
          </div>
        ))}
    </div>
  )
}
