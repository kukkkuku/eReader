import { useEffect, useRef, useState } from 'react'
import { fetchArticle, isUrl, type Article } from '../lib/article'
import InfoTip from './InfoTip'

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
  /** 가져온 기사와 그 주소(붙여넣자마자 가져올 때는 입력 상태가 아직 바뀌기 전이라 주소를 같이 알려 준다) */
  onFetched: (a: Article, url: string) => void
  /** 주소가 이미 정해져 있어 입력칸 없이 버튼만 보일 때 */
  hideInput?: boolean
  /** 처음 나타날 때 바로 가져오기(앱 안 글 목록에서 기사를 골랐을 때) */
  autoStart?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errRaw, setErrRaw] = useState('') // 실패했을 때 서비스가 실제로 돌려준 글의 앞부분(진단용)
  const ac = useRef<AbortController | null>(null)

  const run = async (u: string = url) => {
    setError('')
    setErrRaw('')
    setBusy(true)
    ac.current = new AbortController()
    try {
      onFetched(await fetchArticle(u, ac.current.signal), u.trim())
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError((e as Error).message || '가져오지 못했어요.')
        setErrRaw((e as { raw?: string }).raw ?? '')
      }
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (autoStart && url.trim()) void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** 복사해 둔 주소를 한 번에: 주소칸에 넣고 바로 가져온다 */
  const useAddress = (raw: string) => {
    const t = raw.trim()
    if (!isUrl(t)) return false
    onUrl?.(t)
    void run(t)
    return true
  }
  const pasteFromClipboard = async () => {
    setError('')
    try {
      const t = await navigator.clipboard.readText()
      if (!useAddress(t)) setError('복사해 둔 기사 주소가 없어요. 기사 페이지의 주소를 먼저 복사해 주세요.')
    } catch {
      setError('복사한 내용을 읽지 못했어요. 주소 칸을 길게 눌러 붙여넣어 주세요.')
    }
  }

  const tipEl = (
    <InfoTip wide label="본문을 가져오는 방법과 무료 제한 설명 보기">
      <span className="block">
        「가져오기」를 누르면 이 <b>기사 주소</b>를 외부의 <b>무료 서비스(r.jina.ai)</b>에 보내요. 그 서비스가 기사 페이지를 열어 광고 · 메뉴를 뺀 <b>본문 글만</b> 돌려줘요. 주소 말고 다른 정보는 보내지 않아요.
      </span>
      <span className="mt-1.5 block text-white/80">
        <b className="text-white">안 되는 글</b>: 유료 구독 기사, 로그인이 필요한 글, 자동으로 읽는 걸 막아 둔 사이트.
      </span>
      <span className="mt-1.5 block text-white/80">
        <b className="text-white">무료 횟수 제한</b>: 가입 없이 쓰는 무료 서비스라 짧은 시간에 너무 많이 가져오면 잠시 막혀요. 그러면 「무료 요청 한도를 넘었어요」라고 알려 줘요. 조금 기다렸다 다시 하거나, 기사 본문을 복사해서 아래 칸에 붙여넣으면 돼요.
      </span>
    </InfoTip>
  )

  return (
    <div data-testid="fetchbox">
      {!hideInput && (
        <>
          <div className="-my-1 flex items-center justify-between">
            <label className="block text-[15px] font-semibold" htmlFor="art-url">
              기사 · 유튜브 주소 (선택)
            </label>
            {tipEl}
          </div>
          <div className="mt-1 flex gap-2">
            <input
              id="art-url"
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={url}
              onChange={(e) => onUrl?.(e.target.value)}
              onPaste={(e) => {
                // 주소를 붙여넣으면 「가져오기」를 따로 누르지 않아도 바로 가져온다
                if (useAddress(e.clipboardData.getData('text'))) e.preventDefault()
              }}
              placeholder="https://…"
              data-testid="art-url"
              className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-3 text-[16px]"
            />
            {url.trim() || busy ? (
              <button
                type="button"
                onClick={() => void run()}
                disabled={busy || !url.trim()}
                data-testid="fetch-article"
                className="flex-none rounded-xl bg-forest px-4 py-3 text-[15px] font-semibold text-white disabled:opacity-50"
              >
                {busy ? '가져오는 중…' : '가져오기'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void pasteFromClipboard()}
                data-testid="paste-clip"
                className="flex-none rounded-xl bg-forest px-4 py-3 text-[15px] font-semibold text-white"
              >
                주소 붙여넣기
              </button>
            )}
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
      {hideInput && (
        <span className="ml-1 align-middle">{tipEl}</span>
      )}
      {busy && (
        <button type="button" onClick={() => ac.current?.abort()} className="ml-2 text-sm font-semibold text-neutral-500 underline">
          취소
        </button>
      )}
      {error && (
        <p className="mt-1.5 rounded-xl bg-red-50 px-3 py-2 text-sm leading-relaxed text-red-700" role="alert" data-testid="fetch-error">
          {error}
        </p>
      )}
      {error && errRaw && (
        <details className="mt-1 rounded-xl bg-neutral-100 px-3 py-2 text-xs text-neutral-600" data-testid="raw-details">
          <summary className="cursor-pointer font-semibold">실제로 읽혀 온 글 보기(확인용)</summary>
          <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words">{errRaw}</pre>
        </details>
      )}
    </div>
  )
}
