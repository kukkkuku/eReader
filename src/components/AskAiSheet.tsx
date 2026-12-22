import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Send, Sparkles, X } from 'lucide-react'
import { mapAskText } from '../lib/sentenceMap'
import { AI_SITES, ASK_AIS, ASK_QUESTIONS, askCounts, buildAskText, getAskAi, getPending, sendVia, setAskAi, setPending, type PendingAsk } from '../lib/askAi'
import type { AiAnswer } from '../lib/types'
import AnswerCard from './AnswerCard'
import AnswerTake from './AnswerTake'

interface Props {
  phrase: string
  sentence?: string
  bookTitle?: string
  /** 답을 이 책에 저장한다 */
  bookId: string
  /** 물어본 문장의 자리(재배열 보기). 답을 문장 옆에 표시하는 데 쓴다 */
  anchor?: { para: number; start: number; end: number }
  /** 원본 보기에서 물었으면 그 쪽 */
  page?: number
  onClose: () => void
}

const same = (p: PendingAsk | null, bookId: string, phrase: string, sentence: string) => !!p && p.bookId === bookId && p.phrase === phrase && p.sentence === sentence

/** 고른 문구를 질문과 함께 AI 앱으로 보내고, 받은 답을 복사해 와 저장한다. 앱 안에서 답하지 않고, 각자 쓰는 앱(구독)으로 답을 받는다 */
export default function AskAiSheet({ phrase, sentence, bookTitle, bookId, anchor, page, onClose }: Props) {
  const ph = phrase.trim()
  const sen = (sentence ?? '').trim()
  const [qid, setQid] = useState<string>(ASK_QUESTIONS[0].id)
  const [own, setOwn] = useState('')
  const [ai, setAi] = useState(getAskAi)
  const [menu, setMenu] = useState(false)
  const [pick, setPick] = useState<string | null>(null) // 공유 창이 없을 때: 복사해 둔 글
  const [note, setNote] = useState('')
  const [waiting, setWaiting] = useState<PendingAsk | null>(() => (same(getPending(), bookId, ph, sen) ? getPending() : null))
  const [saved, setSaved] = useState<AiAnswer | null>(null)
  const question = qid === 'own' ? own : (ASK_QUESTIONS.find((q) => q.id === qid)?.ask ?? '')
  // 문장 지도는 정해진 모양(JSON)으로 받아 와 앱이 그림으로 그린다
  const text = qid === 'map' ? mapAskText(sen || ph) : buildAskText({ phrase, sentence, bookTitle, question })
  const counts = askCounts()

  const send = async () => {
    if (!question.trim()) return
    const r = await sendVia(ai, text)
    if (r === 'cancel') return
    const p: PendingAsk = {
      bookId,
      ...(anchor ? anchor : {}),
      ...(page !== undefined ? { page } : {}),
      phrase: ph,
      sentence: sen,
      q: qid === 'own' ? '직접 쓴 질문' : (ASK_QUESTIONS.find((q) => q.id === qid)?.label ?? ''),
      ask: question.trim(),
      sent: text,
      by: ai.url ? ai.name : '',
      at: Date.now(),
    }
    setPending(p)
    setWaiting(p)
    if (r === 'pick') {
      setPick(text)
      setNote('')
    } else if (r === 'shared') {
      setNote('보낼 앱을 고르세요. 답을 받으면 복사해서 돌아와 「답 가져오기」를 눌러요.')
    } else {
      setNote(`질문을 복사해 뒀어요(안 채워져 있으면 붙여넣기). 답을 받으면 복사해서 돌아와 「답 가져오기」를 눌러요.`)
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
            <Sparkles size={18} className="text-forest" /> {saved ? '답을 저장했어요' : 'AI에게 묻기'}
          </p>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-200">
            <X size={22} />
          </button>
        </div>

        {saved ? (
          <div className="mt-3" data-testid="ask-saved">
            <AnswerCard a={saved} />
            <p className="mt-2 text-center text-xs leading-relaxed text-neutral-500">{saved.para !== undefined ? '이 문장 끝에 작은 표시가 생겨요. 누르면 이 답을 다시 볼 수 있어요.' : '위쪽의 「AI 답」에서 다시 볼 수 있어요.'}</p>
            <button type="button" onClick={onClose} className="mt-3 w-full rounded-2xl bg-forest py-3 text-[15px] font-bold text-white active:bg-forest-dark" data-testid="ask-done">
              닫기
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3 rounded-xl bg-white px-3 py-2">
              <p className="font-serif text-[15px] font-bold text-ink">“{ph}”</p>
              {sen && sen !== ph && <p className="mt-1 line-clamp-3 font-serif text-[13px] leading-relaxed text-neutral-600">{sen}</p>}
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
            {qid === 'map' && (
              <p className="mt-2 text-xs leading-relaxed text-neutral-500" data-testid="ask-map-hint">
                AI 앱에서는 기호가 섞인 글로 답이 나와요. 그 답을 복사해 오면 앱이 색칠한 도식으로 그려 줘요.
              </p>
            )}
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

            {/* 고른 AI가 아이콘으로 보인다. 아이콘을 누르면 바꾼다 */}
            <div className="relative mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMenu((v) => !v)}
                aria-label={`보낼 AI: ${ai.name}(누르면 바꾸기)`}
                aria-expanded={menu}
                className="flex h-12 w-12 flex-none items-center justify-center rounded-full border-[1.5px] border-forest/40 bg-white font-bold text-forest active:bg-forest-soft"
                style={{ fontSize: ai.mark.length > 2 ? 12 : ai.mark.length > 1 ? 14 : 18 }}
                data-testid="ask-ai"
              >
                {ai.mark}
              </button>
              <button
                type="button"
                onClick={() => void send()}
                disabled={!question.trim()}
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold disabled:opacity-40 ${waiting ? 'border-[1.5px] border-forest/40 bg-white text-forest active:bg-forest-soft' : 'bg-forest text-white active:bg-forest-dark'}`}
                data-testid="ask-send"
              >
                <Send size={18} /> {waiting ? '다시 보내기' : ai.url ? `${ai.name}에게 보내기` : 'AI 앱으로 보내기'}
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-[61]" onClick={() => setMenu(false)} />
                  <div role="menu" aria-label="보낼 AI 고르기" className="absolute bottom-full left-0 z-[62] mb-2 w-56 overflow-hidden rounded-2xl bg-white py-1 shadow-xl ring-1 ring-black/10" data-testid="ask-ai-menu">
                    {ASK_AIS.map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={x.id === ai.id}
                        onClick={() => {
                          setAskAi(x.id)
                          setAi(x)
                          setMenu(false)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[14px] font-bold text-ink active:bg-neutral-100"
                      >
                        <span className="flex w-5 justify-center text-forest">{x.id === ai.id && <Check size={16} />}</span>
                        <span className="flex-1">{x.name}</span>
                        {counts[x.id] ? <span className="text-[12px] font-medium text-neutral-400">오늘 {counts[x.id]}번</span> : null}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            {note && (
              <p className="mt-2 text-center text-xs leading-relaxed text-neutral-500" data-testid="ask-note">
                {note}
              </p>
            )}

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

            {waiting && (
              <div className="mt-3">
                <AnswerTake pending={waiting} strong onSaved={setSaved} />
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
