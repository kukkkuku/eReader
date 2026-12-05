import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Download } from 'lucide-react'
import { fetchSiteHtml } from '../lib/article'
import { SITE_MSG, siteDoc } from '../lib/siteView'
import SiteLink from './SiteLink'

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** (실험) 사이트 화면을 앱 안에 그대로 띄우고, 링크를 누르면 그 글을 가져오거나 그 화면으로 들어가게 한다.
 *  사이트의 스크립트는 실행하지 않는 정리된 화면이라 사이트와 똑같지 않을 수 있고, 어떤 사이트는 비어 보일 수 있다. */
export default function SitePreview({ url, onPick, onExit }: { url: string; onPick: (url: string) => void; onExit: () => void }) {
  const [stack, setStack] = useState<string[]>([url])
  const cur = stack[stack.length - 1]
  const [st, setSt] = useState<{ kind: 'loading' } | { kind: 'ok'; html: string } | { kind: 'error'; msg: string }>({ kind: 'loading' })
  const [hit, setHit] = useState<{ href: string; text: string } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    const ac = new AbortController()
    setSt({ kind: 'loading' })
    setHit(null)
    fetchSiteHtml(cur, ac.signal)
      .then((html) => !ac.signal.aborted && setSt({ kind: 'ok', html }))
      .catch((e: Error) => !ac.signal.aborted && e.name !== 'AbortError' && setSt({ kind: 'error', msg: e.message || '화면을 가져오지 못했어요.' }))
    return () => ac.abort()
  }, [cur])

  const doc = useMemo(() => (st.kind === 'ok' ? siteDoc(st.html, cur) : ''), [st, cur])

  useEffect(() => {
    const on = (e: MessageEvent) => {
      // 우리가 띄운 iframe에서 온 메시지만 받는다
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const d = e.data as { t?: string; href?: string; text?: string } | null
      if (!d || d.t !== SITE_MSG || typeof d.href !== 'string' || !/^https?:\/\//i.test(d.href)) return
      setHit({ href: d.href, text: typeof d.text === 'string' ? d.text : '' })
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])

  // 링크를 누르면 아래 「이 글 가져오기」 칸이 화면 안에 들어오게 밀어 준다
  const hitBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hit) hitBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [hit])

  const same = hit ? host(hit.href) === host(cur) : false

  return (
    <div data-testid="site-preview">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => (stack.length > 1 ? setStack((s) => s.slice(0, -1)) : onExit())} data-testid="site-back" className="flex items-center gap-1 rounded-lg py-1 pr-2 text-sm font-semibold text-forest active:bg-forest-soft">
          <ChevronLeft size={18} />
          {stack.length > 1 ? '이전 화면' : '카드 목록으로'}
        </button>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">실험</span>
      </div>
      <p className="mb-2 rounded-xl bg-forest-soft px-3 py-1.5 text-xs leading-relaxed text-neutral-600">
        사이트 화면을 앱 안에 띄운 거예요. <b>글 링크를 누르면</b> 아래에 「이 글 가져오기」가 나와요. 사이트의 동작 코드는 실행하지 않아서 모양이 다르거나 비어 보일 수 있어요.
      </p>
      {st.kind === 'loading' && <p className="py-10 text-center text-sm text-neutral-500">사이트 화면을 불러오는 중…</p>}
      {st.kind === 'error' && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700" role="alert">
          {st.msg}
        </p>
      )}
      {st.kind === 'ok' && (
        <iframe
          ref={frame}
          title="사이트 화면"
          srcDoc={doc}
          // allow-scripts만: 앱의 저장소 · 쿠키에는 닿지 못하고, 들어 있는 코드는 링크 누름을 알리는 것 하나뿐이다
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          className="h-[58vh] w-full rounded-xl border border-neutral-200 bg-white"
          data-testid="site-frame"
        />
      )}
      {hit && (
        <div ref={hitBox} className="mt-2 rounded-2xl border border-forest/40 bg-paper p-3 shadow-sm" data-testid="site-hit">
          <p className="line-clamp-2 text-sm font-semibold leading-snug">{hit.text || hit.href}</p>
          <p className="mt-0.5 truncate text-[11px] text-neutral-400">{hit.href.replace(/^https?:\/\/(www\.)?/, '')}</p>
          {same ? (
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => onPick(hit.href)} data-testid="site-import" className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest px-3 py-2 text-sm font-bold text-white active:opacity-80">
                <Download size={16} />이 글 가져오기
              </button>
              <button type="button" onClick={() => setStack((s) => [...s, hit.href])} data-testid="site-go" className="flex-none rounded-xl border border-neutral-300 px-3 py-2 text-sm font-semibold active:bg-forest-soft">
                이 화면으로 이동
              </button>
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs text-neutral-500" data-testid="site-other">다른 사이트의 링크라 앱 안에서 못 열어요.</span>
              <SiteLink url={hit.href} className="flex-none !text-forest" />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
