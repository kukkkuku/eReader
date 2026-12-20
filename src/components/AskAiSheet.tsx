import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Send, Sparkles, X } from 'lucide-react'
import { AI_SITES, ASK_QUESTIONS, buildAskText, sendToAi } from '../lib/askAi'

interface Props {
  phrase: string
  sentence?: string
  bookTitle?: string
  onClose: () => void
}

/** 고른 문구를 질문과 함께 AI 앱으로 보낸다. 앱 안에서 답하지 않고, 각자 쓰는 앱(구독)으로 답을 받는다 */
export default function AskAiSheet({ phrase, sentence, bookTitle, onClose }: Props) {
  const [qid, setQid] = useState<string>(ASK_QUESTIONS[0].id)
  const [own, setOwn] = useState('')
  const [pick, setPick] = useState<string | null>(null) // 공유 창이 없을 때: 복사해 둔 글
  const [note, setNote] = useState('')
  const question = qid === 'own' ? own : (ASK_QUESTIONS.find((q) => q.id === qid)?.ask ?? '')
  const text = buildAskText({ phrase, sentence, bookTitle, question })

  const send = async () => {
    if (!question.trim()) return
    const r = await sendToAi(text)
    if (r === 'pick') {
      setPick(text)
      setNote('')
    } else if (r === 'shared') {
      setNote('보낼 앱을 고르세요. 질문이 앱에 안 들어가 있으면 붙여넣기 하면 돼요(복사해 뒀어요).')
    }
  }

  const chip = (on: boolean) => `rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-bold ${on ? 'border-forest bg-forest-soft text-forest' : 'border-neutral-300 bg-white text-neutral-600'}`
  // 뜻 카드 안에서 열려도 화면 전체 위에 뜨도록 body에 그린다
  return createPortal(
    <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="fixed inset-0 z-[59] bg-black/30" onClick={onClose} />
      <div
        className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-3xl border-t border-neutral-200 bg-paper px-4 pt-4 shadow-2xl"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
        role="dialog"
        aria-label="AI에게 묻기"
        data-testid="ask-sheet"
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[17px] font-bold">
            <Sparkles size={18} className="text-forest" /> AI에게 묻기
          </p>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-200">
            <X size={22} />
          </button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">쓰고 있는 AI 앱(Claude · ChatGPT · Gemini 등)으로 보내요. 답은 그 앱의 구독으로 받아요.</p>

        <div className="mt-3 rounded-xl bg-white px-3 py-2">
          <p className="font-serif text-[15px] font-bold text-ink">“{phrase.trim()}”</p>
          {sentence && sentence.trim() !== phrase.trim() && <p className="mt-1 line-clamp-3 font-serif text-[13px] leading-relaxed text-neutral-600">{sentence}</p>}
        </div>

        <p className="mb-1.5 mt-3 text-xs font-bold text-forest">무엇을 물을까요</p>
        <div className="flex flex-wrap gap-1.5" data-testid="ask-questions">
          {ASK_QUESTIONS.map((q) => (
            <button key={q.id} type="button" className={chip(qid === q.id)} aria-pressed={qid === q.id} onClick={() => setQid(q.id)}>
              {q.label}
            </button>
          ))}
          <button type="button" className={chip(qid === 'own')} aria-pressed={qid === 'own'} onClick={() => setQid('own')} data-testid="ask-own">
            직접 쓰기
          </button>
        </div>
        {qid === 'own' && (
          <textarea
            value={own}
            onChange={(e) => setOwn(e.target.value)}
            rows={3}
            autoFocus
            placeholder="예: 여기서 이 단어를 왜 이렇게 썼어?"
            className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-[15px] outline-none focus:border-forest"
            data-testid="ask-own-text"
          />
        )}

        <button
          type="button"
          onClick={() => void send()}
          disabled={!question.trim()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-forest py-3 text-[15px] font-bold text-white active:bg-forest-dark disabled:opacity-40"
          data-testid="ask-send"
        >
          <Send size={18} /> AI 앱으로 보내기
        </button>
        {note && <p className="mt-2 text-center text-xs text-neutral-500" data-testid="ask-note">{note}</p>}

        {pick && (
          <div className="mt-3" data-testid="ask-sites">
            <p className="text-xs leading-relaxed text-neutral-500">질문을 복사해 뒀어요. 쓰는 AI를 고르세요(질문이 안 채워져 있으면 붙여넣기).</p>
            <div className="mt-2 flex gap-1.5">
              {AI_SITES.map((s) => (
                <a key={s.id} href={s.url(pick)} target="_blank" rel="noreferrer" className="flex-1 rounded-xl border-[1.5px] border-forest/40 bg-white py-2 text-center text-[13px] font-bold text-forest active:bg-forest-soft">
                  {s.name}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
