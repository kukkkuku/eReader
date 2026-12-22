import { useState } from 'react'
import { BookOpen, Copy, Trash2 } from 'lucide-react'
import { askConfirm } from '../lib/confirm'
import { deleteAnswer } from '../lib/db'
import type { AiAnswer } from '../lib/types'
import AnswerBody, { answerPlain, mapOf } from './AnswerBody'

const dateOf = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** AI 답 하나: 무엇을 물었는지 · 어느 문장인지 · 답. 답 팝업과 모아보기에서 같이 쓴다 */
export default function AnswerCard({ a, clamp, onGo }: { a: AiAnswer; /** 긴 답은 접어 두고 누르면 편다 */ clamp?: boolean; /** 본문의 그 문장으로 */ onGo?: () => void }) {
  const [open, setOpen] = useState(!clamp)
  const [msg, setMsg] = useState('')
  const act = 'flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-bold active:bg-neutral-100'
  const remove = async () => {
    if (await askConfirm('이 AI 답을 지울까요?')) await deleteAnswer(a.id)
  }
  return (
    <article className="rounded-2xl border border-neutral-200 bg-white p-3" data-testid="answer-card">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
        <span className="rounded-full bg-forest-soft px-2 py-0.5 text-forest">{a.q}</span>
        <span className="text-neutral-400">
          {a.by ? `${a.by} · ` : ''}
          {dateOf(a.createdAt)}
        </span>
      </div>
      <p className="mt-2 font-serif text-[15px] font-bold text-ink">“{a.phrase.trim()}”</p>
      {a.sentence.trim() && a.sentence.trim() !== a.phrase.trim() && <p className="mt-0.5 line-clamp-2 font-serif text-[13px] leading-relaxed text-neutral-500">{a.sentence.trim()}</p>}
      <div className={`mt-2 ${open ? '' : 'max-h-28 overflow-hidden'}`} onClick={() => clamp && !open && setOpen(true)} data-testid="answer-text">
        <AnswerBody a={a} />
      </div>
      {clamp && !open && (a.answer.length > 120 || a.answer.split('\n').length > 4 || !!mapOf(a)) && (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 text-[12px] font-bold text-forest">
          더 보기
        </button>
      )}
      <div className="mt-2 flex items-center gap-1 border-t border-neutral-100 pt-1.5 text-neutral-600">
        {onGo && (
          <button type="button" onClick={onGo} className={`${act} text-forest`} data-testid="answer-go">
            <BookOpen size={15} /> 본문에서 보기
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            void copyText(answerPlain(a)).then((ok) => {
              setMsg(ok ? '복사했어요' : '복사하지 못했어요')
              setTimeout(() => setMsg(''), 1600)
            })
          }
          className={act}
        >
          <Copy size={15} /> {msg || '복사'}
        </button>
        <button type="button" onClick={() => void remove()} className={`${act} ml-auto text-red-700`} data-testid="answer-delete">
          <Trash2 size={15} /> 삭제
        </button>
      </div>
    </article>
  )
}
