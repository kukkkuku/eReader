import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import { checkAnswer, setPending, tidyAnswer, type PendingAsk } from '../lib/askAi'
import { putAnswer } from '../lib/db'
import type { AiAnswer } from '../lib/types'
import { MAP_Q, looksLikeBrokenMap, parseMapAnswer } from '../lib/sentenceMap'
import { newId } from '../lib/util'

/** AI 앱에서 복사해 온 답을 받아 저장한다: 「답 가져오기」(복사한 글 읽기) 또는 칸에 붙여넣기 */
export default function AnswerTake({ pending, strong, onSaved }: { pending: PendingAsk; /** 지금 가장 먼저 할 일이면 진하게 */ strong?: boolean; onSaved: (a: AiAnswer) => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (raw: string) => {
    const why = checkAnswer(raw, pending)
    if (why) {
      setErr(why)
      return
    }
    // 문장 지도 답(JSON)이면 그림으로 그릴 수 있게 정리해 둔다
    const map = parseMapAnswer(raw, pending.sentence || pending.phrase)
    if (!map && pending.q === MAP_Q && looksLikeBrokenMap(raw)) {
      setErr('답이 중간에 끊겼거나 일부만 복사됐어요. AI 앱에서 답이 끝까지 나온 뒤 전체를 복사해서 다시 눌러 주세요.')
      return
    }
    setBusy(true)
    const now = Date.now()
    const a: AiAnswer = {
      id: newId(),
      bookId: pending.bookId,
      ...(pending.para !== undefined && pending.start !== undefined && pending.end !== undefined ? { para: pending.para, start: pending.start, end: pending.end } : {}),
      ...(pending.page !== undefined ? { page: pending.page } : {}),
      phrase: pending.phrase,
      sentence: pending.sentence,
      q: pending.q,
      ask: pending.ask,
      answer: map ? JSON.stringify(map) : tidyAnswer(raw),
      by: pending.by,
      createdAt: now,
      updatedAt: now,
    }
    await putAnswer(a)
    setPending(null)
    setBusy(false)
    onSaved(a)
  }

  const fromClipboard = async () => {
    setErr('')
    try {
      await save(await navigator.clipboard.readText())
    } catch {
      setErr('복사한 글을 읽지 못했어요. 아래 칸을 길게 눌러 「붙여넣기」 해 주세요.')
    }
  }

  return (
    <div data-testid="answer-take">
      <button
        type="button"
        onClick={() => void fromClipboard()}
        disabled={busy}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[15px] font-bold disabled:opacity-40 ${strong ? 'bg-forest text-white active:bg-forest-dark' : 'border-[1.5px] border-forest/40 bg-white text-forest active:bg-forest-soft'}`}
        data-testid="answer-take-btn"
      >
        <ClipboardPaste size={18} /> 답 가져오기
      </button>
      {err && (
        <p className="mt-2 text-xs leading-relaxed text-red-700" role="alert" data-testid="answer-take-err">
          {err}
        </p>
      )}
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setErr('')
        }}
        onPaste={(e) => {
          const t = e.clipboardData.getData('text/plain')
          if (!t.trim()) return
          e.preventDefault()
          setText(t)
          void save(t)
        }}
        rows={2}
        placeholder="또는 여기를 길게 눌러 답을 붙여넣어도 돼요"
        aria-label="AI 답 붙여넣기"
        className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-[14px] outline-none focus:border-forest"
        data-testid="answer-take-box"
      />
      {text.trim() && (
        <button type="button" onClick={() => void save(text)} disabled={busy} className="mt-1.5 w-full rounded-xl bg-forest py-2.5 text-[14px] font-bold text-white active:bg-forest-dark disabled:opacity-40" data-testid="answer-take-save">
          이 글을 답으로 저장
        </button>
      )}
    </div>
  )
}
