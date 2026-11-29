// 원본 PDF를 그림 그대로 보여 주는 화면. 쪽마다 캔버스로 그리고, 그 위에 보이지 않는 글자 층을 겹쳐 단어를 누를 수 있게 한다.
import { memo, useEffect, useRef, useState } from 'react'
import type * as PdfJs from 'pdfjs-dist'
import { pdfjs } from '../lib/pdfjs'
import 'pdfjs-dist/web/pdf_viewer.css'
import type { TappedWord } from '../lib/wordAt'
import PageScroller from './PageScroller'

interface Props {
  data: ArrayBuffer
  zoom: number
  initialPage: number
  jump: { page: number; n: number } | null
  onLoaded: (total: number) => void
  onPage: (page: number) => void
  onTap: (hit: TappedWord | null) => void
  onScrollStart: () => void
  onError: (msg: string) => void
  spread?: boolean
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
    <>
      <canvas ref={canvasRef} width={0} height={0} className="absolute inset-0 block mix-blend-multiply" style={{ width: cssW, height: cssH }} />
      <div ref={textRef} className="textLayer" />
    </>
  )
})

export default function PdfView({ data, zoom, initialPage, jump, onLoaded, onPage, onTap, onScrollStart, onError, spread }: Props) {
  const [doc, setDoc] = useState<PdfJs.PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<{ w: number; h: number }[] | null>(null)
  const cbs = useRef({ onLoaded, onError })
  cbs.current = { onLoaded, onError }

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

  if (!doc || !sizes) return <p className="p-6 text-center text-neutral-500">PDF 여는 중…</p>

  return (
    <PageScroller
      sizes={sizes}
      zoom={zoom}
      initialPage={initialPage}
      jump={jump}
      onPage={onPage}
      onTap={onTap}
      onScrollStart={onScrollStart}
      spread={spread}
      renderPage={(i, c) => <PdfPage doc={doc} index={i} s={c.s} cssW={c.cssW} cssH={c.cssH} visible={c.visible} />}
    />
  )
}
