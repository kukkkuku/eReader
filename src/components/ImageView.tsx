// 사진으로 만든 책의 원본 보기: 사진 그대로 보여 주고, 읽어 낸 단어 위치에 보이지 않는 글자 층을 겹쳐 단어를 누를 수 있게 한다.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ImagePage } from '../lib/types'
import type { TappedWord } from '../lib/wordAt'
import PageScroller from './PageScroller'

interface Props {
  pages: ImagePage[]
  zoom: number
  initialPage: number
  jump: { page: number; n: number } | null
  onLoaded: (total: number) => void
  onPage: (page: number) => void
  onTap: (hit: TappedWord | null) => void
  onScrollStart: () => void
  spread?: boolean
}

interface PageProps {
  page: ImagePage
  s: number
  cssW: number
  cssH: number
  visible: boolean
}

let measureCtx: CanvasRenderingContext2D | null = null
function textWidth(text: string, fontPx: number): number {
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return 0
  measureCtx.font = `${fontPx}px sans-serif`
  return measureCtx.measureText(text).width
}

const ImagePageView = memo(function ImagePageView({ page, s, cssW, cssH, visible }: PageProps) {
  const [url, setUrl] = useState<string | null>(null)
  const textRef = useRef<HTMLDivElement>(null)

  // 보일 때만 사진 주소를 만들고, 멀어지면 풀어서 메모리를 돌려준다
  useEffect(() => {
    if (!visible) return
    const u = URL.createObjectURL(new Blob([page.buf], { type: page.type }))
    setUrl(u)
    return () => {
      URL.revokeObjectURL(u)
      setUrl(null)
    }
  }, [visible, page])

  // 글자 층: 단어마다 사진 위의 자리에 맞춰 놓는다(보이지 않는 글자). 글자 폭이 상자 폭과 맞도록 가로로 늘이고 줄인다.
  useLayoutEffect(() => {
    const box = textRef.current
    if (!box) return
    box.replaceChildren()
    if (!visible) return
    const frag = document.createDocumentFragment()
    for (const w of page.words) {
      const h = Math.max(4, (w.y1 - w.y0) * s)
      const bw = Math.max(2, (w.x1 - w.x0) * s)
      const font = Math.max(4, (w.lh ?? w.y1 - w.y0) * s) * 0.8 // 같은 줄은 같은 글자 크기
      const nat = textWidth(w.t, font)
      const span = document.createElement('span')
      span.textContent = w.t
      span.style.left = `${w.x0 * s}px`
      span.style.top = `${w.y0 * s}px`
      span.style.fontSize = `${font}px`
      span.style.lineHeight = `${h}px`
      span.style.fontFamily = 'sans-serif'
      if (nat > 0) span.style.transform = `scaleX(${bw / nat})`
      frag.appendChild(span)
    }
    box.appendChild(frag)
    return () => box.replaceChildren()
  }, [visible, page, s])

  return (
    <>
      {url && <img src={url} alt="" draggable={false} className="absolute inset-0 block select-none mix-blend-multiply" style={{ width: cssW, height: cssH }} />}
      <div ref={textRef} data-ocr="1" className="textLayer" style={{ width: cssW, height: cssH }} />
    </>
  )
})

export default function ImageView({ pages, zoom, initialPage, jump, onLoaded, onPage, onTap, onScrollStart, spread }: Props) {
  const sizes = useMemo(() => pages.map((p) => ({ w: p.w, h: p.h })), [pages])
  const loaded = useRef(onLoaded)
  loaded.current = onLoaded
  useEffect(() => loaded.current(pages.length), [pages.length])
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
      renderPage={(i, c) => <ImagePageView page={pages[i]} s={c.s} cssW={c.cssW} cssH={c.cssH} visible={c.visible} />}
    />
  )
}
