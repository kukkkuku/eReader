import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { fetchArticleLinks, type ArticleLink } from '../lib/article'

/** 앱 안에서 글 고르기: 사이트 화면에서 기사 링크를 뽑아 목록으로 보여 준다. 고르면 그 기사를 바로 가져온다(앱을 벗어나지 않는다). */
export default function ArticlePicker({ name, url, onPick, onClose }: { name: string; url: string; onPick: (url: string) => void; onClose: () => void }) {
  const [st, setSt] = useState<{ kind: 'loading' } | { kind: 'ok'; links: ArticleLink[] } | { kind: 'error'; msg: string }>({ kind: 'loading' })
  const [rev, setRev] = useState(0)

  useEffect(() => {
    const ac = new AbortController()
    setSt({ kind: 'loading' })
    fetchArticleLinks(url, ac.signal)
      .then((links) => !ac.signal.aborted && setSt({ kind: 'ok', links }))
      .catch((e: Error) => !ac.signal.aborted && e.name !== 'AbortError' && setSt({ kind: 'error', msg: e.message || '목록을 가져오지 못했어요.' }))
    return () => ac.abort()
  }, [url, rev])

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={`${name} 글 고르기`}
        className="flex max-h-[85%] w-full dialog-w flex-col rounded-t-3xl bg-paper p-5 shadow-xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(16px + var(--safe-bottom))' }}
        onClick={(e) => e.stopPropagation()}
        data-testid="article-picker"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-snug">{name}</h2>
            <p className="text-xs text-neutral-500">사이트 첫 화면의 기사 링크예요(주소에 날짜가 있으면 최신순). 누르면 본문을 바로 가져와요</p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="-mr-1 flex-none rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100">
            <X size={22} />
          </button>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {st.kind === 'loading' && <p className="py-8 text-center text-sm text-neutral-500">글 목록을 불러오는 중…</p>}
          {st.kind === 'error' && (
            <div className="py-4" role="alert">
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700">{st.msg}</p>
              <button type="button" onClick={() => setRev((n) => n + 1)} className="mt-3 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-semibold">
                다시 불러오기
              </button>
            </div>
          )}
          {st.kind === 'ok' && st.links.length === 0 && (
            <p className="py-6 text-sm leading-relaxed text-neutral-600" data-testid="picker-empty">
              이 사이트에서는 글 목록을 찾지 못했어요. 「사이트 열기」로 가서 읽을 기사의 주소를 복사한 뒤 「기사 붙여넣기」에 넣어 주세요.
            </p>
          )}
          {st.kind === 'ok' && st.links.length > 0 && (
            <ul className="divide-y divide-neutral-100" data-testid="picker-list">
              {st.links.map((l) => (
                <li key={l.url}>
                  <button type="button" onClick={() => onPick(l.url)} data-testid="picker-item" className="block w-full py-3 text-left active:bg-forest-soft">
                    <span className="block text-[15px] font-semibold leading-snug">{l.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-neutral-400">
                      {l.date && <b className="mr-1.5 font-semibold text-forest">{l.date}</b>}
                      {l.url.replace(/^https?:\/\/(www\.)?/, '')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
          <a href={url} target="_blank" rel="noreferrer" className="mr-1 font-semibold text-forest underline" data-testid="picker-site">
            사이트에서 직접 보기
          </a>
          ·
          목록은 무료 글 추출 서비스(r.jina.ai)를 거쳐 가져와요(사이트 주소가 서비스로 전달돼요). 사이트마다 달라 일부 글이 빠지거나 목록이 안 나올 수 있어요.
        </p>
      </div>
    </div>
  )
}
