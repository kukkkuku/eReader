import { useState } from 'react'
import { X } from 'lucide-react'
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" onClick={busy ? undefined : onClose}>
      <div className="dialog-fit dialog-w flex w-full flex-col rounded-3xl bg-paper shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="paste-article">
        <div className="flex flex-none items-center justify-between px-5 pb-1 pt-4">
          <h2 className="text-xl font-bold">영어 기사 붙여넣기</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="닫기" data-testid="paste-close" className="-mr-1.5 rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100 disabled:opacity-40">
            <X size={22} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-2 pt-1">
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
          <label className="mt-3 block flex-none text-[15px] font-semibold" htmlFor="art-title">
            제목 (선택)
          </label>
          <input
            id="art-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full flex-none rounded-xl border border-neutral-300 px-3 py-2.5 text-[16px]"
          />
          <label className="mt-3 block flex-none text-[15px] font-semibold" htmlFor="art-body">
            영어 기사 본문
          </label>
          {/* 남는 높이를 이 칸이 채운다(화면이 크면 길어지고 작으면 줄어듦) */}
          <textarea
            id="art-body"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="article-body"
            className="mt-1 min-h-[6rem] w-full flex-1 resize-none rounded-xl border border-neutral-300 px-3 py-2.5 font-serif text-[15px] leading-relaxed"
          />
          {isUrl(text) && (
            <div className="mt-2 flex-none rounded-xl bg-amber-50 px-3 py-2.5" data-testid="url-in-body">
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
            <p className="mt-2 flex-none rounded-xl bg-forest-soft px-3 py-2 text-sm text-forest" role="status" data-testid="fetch-done">
              본문을 가져왔어요. 필요 없는 부분은 지우고 추가하세요.
              {src?.image ? ' 기사 속 대표 이미지는 서재 표지로 가져와요(못 가져오면 신문 그림이 나와요).' : ' 대표 이미지는 못 찾아서 신문 그림을 표지로 써요.'}
            </p>
          )}
          {error && (
            <p className="mt-2 flex-none rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="flex-none border-t border-black/5 px-5 pb-3 pt-2.5">
          <button
            type="button"
            onClick={() => void add()}
            disabled={busy || text.trim().length < 10}
            data-testid="article-add"
            className="w-full rounded-2xl bg-forest py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? '추가 중…' : '서재에 추가'}
          </button>
        </div>
      </div>
    </div>
  )
}
