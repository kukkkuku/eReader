import { useState } from 'react'
import { createTextBook } from '../lib/bookBuilders'

/** 영어 기사(글)를 붙여넣어 서재에 책으로 추가 */
export default function PasteArticleDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const add = async () => {
    setError('')
    setBusy(true)
    try {
      onAdded(await createTextBook(title, text))
    } catch (e) {
      setError((e as Error).message || '추가하지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={busy ? undefined : onClose}>
      <div className="max-h-[92%] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="paste-article">
        <h2 className="text-2xl font-bold">영어 기사 붙여넣기</h2>
        <label className="mt-5 block text-[15px] font-semibold" htmlFor="art-title">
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
          rows={9}
          data-testid="article-body"
          className="mt-1.5 w-full rounded-xl border border-neutral-300 px-3 py-3 font-serif text-[15px] leading-relaxed"
        />
        {error && (
          <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex items-center justify-between gap-3">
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
