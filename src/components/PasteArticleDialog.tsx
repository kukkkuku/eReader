import { useState } from 'react'
import { isUrl } from '../lib/article'
import { createTextBook } from '../lib/bookBuilders'
import FetchBox from './FetchBox'

/** 영어 기사(글)를 붙여넣어 서재에 책으로 추가 */
export default function PasteArticleDialog({ onClose, onAdded, initialUrl }: { onClose: () => void; onAdded: (id: string) => void; initialUrl?: string }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [url, setUrl] = useState(initialUrl ?? '')
  const [fetched, setFetched] = useState(false)
  // 주소로 가져온 기사의 출처 주소 · 대표 이미지
  const [src, setSrc] = useState<{ url: string; image?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const add = async () => {
    setError('')
    setBusy(true)
    try {
      onAdded(await createTextBook(title, text, { url: src?.url, imageUrl: src?.image }))
    } catch (e) {
      setError((e as Error).message || '추가하지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={busy ? undefined : onClose}>
      <div className="dialog-h w-full dialog-w overflow-y-auto rounded-3xl bg-paper p-6 shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="paste-article">
        <h2 className="text-2xl font-bold">영어 기사 붙여넣기</h2>
        <div className="mt-4">
          <FetchBox
            url={url}
            onUrl={setUrl}
            autoStart={!!initialUrl}
            onFetched={(a) => {
              setTitle((t) => t || a.title)
              setText(a.body)
              setSrc({ url: url.trim(), image: a.image })
              setFetched(true)
            }}
          />
        </div>
        <label className="mt-4 block text-[15px] font-semibold" htmlFor="art-title">
          제목 (선택)
        </label>
        <input
          id="art-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-3 text-[16px]"
        />
        <label className="mt-4 block text-[15px] font-semibold" htmlFor="art-body">
          영어 기사 본문
        </label>
        <textarea
          id="art-body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          data-testid="article-body"
          style={{ height: 'clamp(7rem, 30dvh, 24rem)' }}
          className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-3 font-serif text-[15px] leading-relaxed"
        />
        {isUrl(text) && (
          <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2.5" data-testid="url-in-body">
            <p className="mb-2 text-sm text-amber-900">붙여넣은 것이 기사 <b>주소</b>예요. 본문을 가져올까요?</p>
            <FetchBox
              url={text.trim()}
              hideInput
              onFetched={(a) => {
                setSrc({ url: text.trim(), image: a.image })
                setTitle((t) => t || a.title)
                setText(a.body)
                setFetched(true)
              }}
            />
          </div>
        )}
        {fetched && (
          <p className="mt-3 rounded-xl bg-forest-soft px-3 py-2 text-sm text-forest" role="status" data-testid="fetch-done">
            본문을 가져왔어요. 필요 없는 부분은 지우고 추가하세요.
            {src?.image ? ' 기사 속 대표 이미지는 서재 표지로 가져와요(못 가져오면 신문 그림이 나와요).' : ' 대표 이미지는 못 찾아서 신문 그림을 표지로 써요.'}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-foot mt-5 flex items-center justify-between gap-3 bg-paper">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-2xl border border-neutral-200 px-5 py-3 font-semibold disabled:opacity-40">
            닫기
          </button>
          <button
            type="button"
            onClick={() => void add()}
            disabled={busy || text.trim().length < 10}
            data-testid="article-add"
            className="rounded-2xl bg-forest px-6 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? '추가 중…' : '서재에 추가'}
          </button>
        </div>
      </div>
    </div>
  )
}
