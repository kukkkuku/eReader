import { useEffect, useRef, useState } from 'react'
import { fetchArticle, type Article } from '../lib/article'

/** 기사 주소로 본문 가져오기. 가져온 글은 바로 책으로 만들지 않고 부모가 입력창에 채워 준다. */
export default function FetchBox({
  url,
  onUrl,
  onFetched,
  hideInput,
  autoStart,
}: {
  url: string
  onUrl?: (u: string) => void
  onFetched: (a: Article) => void
  /** 주소가 이미 정해져 있어 입력칸 없이 버튼만 보일 때 */
  hideInput?: boolean
  /** 처음 나타날 때 바로 가져오기(앱 안 글 목록에서 기사를 골랐을 때) */
  autoStart?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ac = useRef<AbortController | null>(null)

  const run = async () => {
    setError('')
    setBusy(true)
    ac.current = new AbortController()
    try {
      onFetched(await fetchArticle(url, ac.current.signal))
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message || '가져오지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (autoStart && url.trim()) void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div data-testid="fetchbox">
      {!hideInput && (
        <>
          <label className="block text-[15px] font-semibold" htmlFor="art-url">
            기사 주소 (선택)
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="art-url"
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={url}
              onChange={(e) => onUrl?.(e.target.value)}
              placeholder="https://…"
              data-testid="art-url"
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-3 text-[16px]"
            />
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy || !url.trim()}
              data-testid="fetch-article"
              className="flex-none rounded-xl bg-forest px-4 py-3 text-[15px] font-semibold text-white disabled:opacity-50"
            >
              {busy ? '가져오는 중…' : '가져오기'}
            </button>
          </div>
        </>
      )}
      {hideInput && (
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy}
          data-testid="fetch-article"
          className="rounded-xl bg-forest px-4 py-2.5 text-[15px] font-semibold text-white disabled:opacity-50"
        >
          {busy ? '가져오는 중…' : '이 주소에서 기사 본문 가져오기'}
        </button>
      )}
      {busy && (
        <button type="button" onClick={() => ac.current?.abort()} className="ml-2 text-sm font-semibold text-neutral-500 underline">
          취소
        </button>
      )}
      <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
        주소는 무료 글 추출 서비스(r.jina.ai)로 보내져 본문을 가져와요. 구독 기사 · 접근을 막은 사이트는 안 될 수 있고, 무료 횟수 제한이 있어요.
      </p>
      {error && (
        <p className="mt-1.5 rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700" role="alert" data-testid="fetch-error">
          {error}
        </p>
      )}
    </div>
  )
}
