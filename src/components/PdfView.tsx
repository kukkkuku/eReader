// 원본 PDF를 그림 그대로 보여 주는 화면. 쪽마다 캔버스로 그리고, 그 위에 보이지 않는 글자 층을 겹쳐 단어를 누를 수 있게 한다.
// 화면에 보이는 쪽 근처만 그려서(멀어지면 지움) 메모리를 아낀다.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type * as PdfJs from 'pdfjs-dist'
import { pdfjs } from '../lib/pdfjs'
import 'pdfjs-dist/web/pdf_viewer.css'
import { sentenceAround, wordAtPoint, type TappedWord } from '../lib/wordAt'

const GAP = 8
const SIDE = 8
const TAP_MAX_MOVE = 10

interface Props {
  data: ArrayBuffer
  zoom: number
  initialPage: number
  jump: { page: number; n: number } | null
  onLoaded: (total: number) => void
  onPage: (page: number) => void
  /** 단어를 눌렀으면 그 단어, 빈 곳을 눌렀으면 null */
  onTap: (hit: TappedWord | null) => void
  onScrollStart: () => void
  onError: (msg: string) => void
}

interface PageProps {
  doc: PdfJs.PDFDocumentProxy
  index: number
  s: number
  cssW: number
  cssH: number
  visible: boolean
}

const PdfPage = memo(function PdfPage({ doc, index, s, cssW, cssH, visible }: PageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let task: PdfJs.RenderTask | null = null
    let tl: InstanceType<typeof pdfjs.TextLayer> | null = null
    void (async () => {
      const page = await doc.getPage(index + 1)
      if (cancelled) return
      const canvas = canvasRef.current
      const text = textRef.current
      if (!canvas || !text) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const vp = page.getViewport({ scale: s })
      canvas.width = Math.floor(vp.width * dpr)
      canvas.height = Math.floor(vp.height * dpr)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      task = page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: s * dpr }) })
      await task.promise
      if (cancelled) return
      text.replaceChildren()
      tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: vp })
      await tl.render()
    })().catch(() => {
      /* 그리기가 취소된 경우 등 */
    })
    return () => {
      cancelled = true
      task?.cancel()
      tl?.cancel()
      const c = canvasRef.current
      if (c) {
        c.width = 0
        c.height = 0
      }
      textRef.current?.replaceChildren()
    }
  }, [visible, doc, index, s])

  return (
    <div
      data-page={index}
      className="relative flex-none bg-white shadow"
      style={{ width: cssW, height: cssH, ['--scale-factor' as string]: s }}
    >
      <canvas ref={canvasRef} width={0} height={0} className="absolute inset-0 block" style={{ width: cssW, height: cssH }} />
      <div ref={textRef} className="textLayer" />
    </div>
  )
})

/** 글자 조각(줄 단위)이 속한 글자 층 전체에서, 누른 단어가 든 문장을 구한다 */
function layerSentence(node: Text, start: number, end: number): string | undefined {
  const layer = node.parentElement?.closest('.textLayer')
  if (!layer) return undefined
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
  let text = ''
  let off = -1
  let prevSize = 0
  let n: Node | null
  while ((n = walker.nextNode())) {
    const t = n.textContent ?? ''
    // 글자 크기가 크게 달라지는 곳(제목 ↔ 본문)은 문장 경계로 본다
    const size = Number(/([\d.]+)px/.exec((n.parentElement as HTMLElement | null)?.style.fontSize ?? '')?.[1] ?? 0)
    if (prevSize && size && (size > prevSize * 1.2 || size < prevSize / 1.2)) text += '\u2029'
    if (size) prevSize = size
    if (text && !/\s$/.test(text) && !/^\s/.test(t) && !text.endsWith('\u2029')) text += ' '
    if (n === node) off = text.length
    text += t
  }
  return off < 0 ? undefined : sentenceAround(text, off + start, off + end)
}

export default function PdfView({ data, zoom, initialPage, jump, onLoaded, onPage, onTap, onScrollStart, onError }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PdfJs.PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<{ w: number; h: number }[] | null>(null)
  const [width, setWidth] = useState(0)
  const [vis, setVis] = useState<Set<number>>(() => new Set())
  const curRef = useRef(initialPage)
  const restored = useRef(false)
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  const topsRef = useRef<number[]>([])
  const cbs = useRef({ onLoaded, onPage, onTap, onScrollStart, onError })
  cbs.current = { onLoaded, onPage, onTap, onScrollStart, onError }

  // 파일 열기 + 모든 쪽의 크기 조사(쪽 자리를 미리 잡아 두려고)
  useEffect(() => {
    let alive = true
    const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) })
    task.promise
      .then(async (d) => {
        const total = d.numPages
        const out: { w: number; h: number }[] = []
        for (let i = 1; i <= total; i += 25) {
          const part = await Promise.all(
            Array.from({ length: Math.min(25, total - i + 1) }, (_, k) =>
              d.getPage(i + k).then((p) => {
                const v = p.getViewport({ scale: 1 })
                return { w: v.width, h: v.height }
              }),
            ),
          )
          if (!alive) return
          out.push(...part)
        }
        if (!alive) return
        setDoc(d)
        setSizes(out)
        cbs.current.onLoaded(total)
      })
      .catch(() => alive && cbs.current.onError('PDF를 열지 못했어요. 파일이 깨졌거나 암호가 걸려 있을 수 있어요.'))
    return () => {
      alive = false
      void task.destroy()
    }
  }, [data])

  // 화면 폭 감시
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
    if (!sizes || width < 50) return null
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

  // 보이는 쪽 근처만 그린다
  useEffect(() => {
    const root = scrollRef.current
    if (!root || !doc || !sizes) return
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
  }, [doc, sizes])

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
      data-testid="pdfview"
      className="absolute inset-0 overflow-auto bg-neutral-200"
      style={{ touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
      onScroll={onScroll}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (down.current = null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {!layout && <p className="p-6 text-center text-neutral-500">PDF 여는 중…</p>}
      {layout && doc && (
        <div className="flex flex-col items-center" style={{ gap: GAP, padding: SIDE, width: 'max-content', minWidth: '100%' }}>
          {layout.pages.map((pg, i) => (
            <PdfPage key={i} doc={doc} index={i} s={pg.s} cssW={pg.cssW} cssH={pg.cssH} visible={vis.has(i)} />
          ))}
        </div>
      )}
    </div>
  )
}
