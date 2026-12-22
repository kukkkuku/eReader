import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, GraduationCap, Sparkles } from 'lucide-react'
import { getPending, setPending, type PendingAsk } from '../lib/askAi'
import { putAnswer } from '../lib/db'
import type { AiAnswer } from '../lib/types'
import AnswerCard from './AnswerCard'
import AnswerTake from './AnswerTake'

/** 퀴즈 순서: 몰랐던 것 먼저, 그다음 오래 안 푼 것 */
const quizOrder = (list: AiAnswer[]) =>
  [...list].sort((a, b) => (b.no ?? 0) - (b.ok ?? 0) - ((a.no ?? 0) - (a.ok ?? 0)) || (a.quizAt ?? 0) - (b.quizAt ?? 0))

/** 문장 속에서 물어본 표현만 굵게 */
function Sentence({ a }: { a: AiAnswer }) {
  const s = a.sentence.trim() || a.phrase.trim()
  const i = s.indexOf(a.phrase.trim())
  if (i < 0) return <>{s}</>
  return (
    <>
      {s.slice(0, i)}
      <b className="rounded bg-forest-soft px-0.5 text-forest">{a.phrase.trim()}</b>
      {s.slice(i + a.phrase.trim().length)}
    </>
  )
}

/** 모은 답으로 푸는 퀴즈: 문장과 질문을 보고 떠올린 뒤 답을 확인한다. 몰랐던 것은 뒤에 다시 나온다 */
function Quiz({ answers, onClose }: { answers: AiAnswer[]; onClose: () => void }) {
  const [queue, setQueue] = useState<AiAnswer[]>(() => quizOrder(answers))
  const [shown, setShown] = useState(false)
  const [first, setFirst] = useState(0) // 한 번에 안 것
  const [missed] = useState(() => new Set<string>())
  // 지금까지의 횟수(한 번 더 풀어도 이어서 센다)
  const stats = useRef(new Map(answers.map((a) => [a.id, { ok: a.ok ?? 0, no: a.no ?? 0 }])))
  const total = answers.length
  const cur = queue[0]
  const done = total - new Set(queue.map((x) => x.id)).size

  const mark = (knew: boolean) => {
    if (!cur) return
    const st = stats.current.get(cur.id) ?? { ok: 0, no: 0 }
    const next = { ok: st.ok + (knew ? 1 : 0), no: st.no + (knew ? 0 : 1) }
    stats.current.set(cur.id, next)
    void putAnswer({ ...cur, ...next, quizAt: Date.now() })
    if (knew && !missed.has(cur.id)) setFirst((n) => n + 1)
    if (!knew) missed.add(cur.id)
    setQueue((q) => (knew ? q.slice(1) : [...q.slice(1), q[0]]))
    setShown(false)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="answer-quiz">
      <div className="h-1.5 flex-none overflow-hidden rounded-full bg-neutral-200">
        <div className="h-full rounded-full bg-forest transition-[width]" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <p className="mt-1.5 flex-none text-right text-[12px] font-bold text-neutral-400" data-testid="quiz-progress">
        {done} / {total}
      </p>
      {!cur ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center" data-testid="quiz-done">
          <GraduationCap size={40} className="text-forest" />
          <p className="mt-3 text-[18px] font-bold text-ink">다 풀었어요</p>
          <p className="mt-1 text-[14px] text-neutral-500">
            {total}개 중 {first}개를 한 번에 알았어요
          </p>
          <button
            type="button"
            onClick={() => {
              setQueue(quizOrder(answers))
              setFirst(0)
              missed.clear()
            }}
            className="mt-5 w-full max-w-xs rounded-2xl border-[1.5px] border-forest/40 bg-white py-3 text-[15px] font-bold text-forest active:bg-forest-soft"
          >
            한 번 더
          </button>
          <button type="button" onClick={onClose} className="mt-2 w-full max-w-xs rounded-2xl bg-forest py-3 text-[15px] font-bold text-white active:bg-forest-dark" data-testid="quiz-close">
            닫기
          </button>
        </div>
      ) : (
        <>
          <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
            <div className="rounded-2xl border border-neutral-200 bg-white p-4">
              <span className="rounded-full bg-forest-soft px-2 py-0.5 text-[11px] font-bold text-forest">{cur.q}</span>
              <p className="mt-3 font-serif text-[18px] leading-relaxed text-ink" data-testid="quiz-sentence">
                <Sentence a={cur} />
              </p>
              {cur.q === '직접 쓴 질문' && <p className="mt-2 text-[13px] text-neutral-500">{cur.ask}</p>}
              {shown ? (
                <p className="mt-4 whitespace-pre-wrap break-words border-t border-neutral-100 pt-3 text-[15px] leading-relaxed text-ink" data-testid="quiz-answer">
                  {cur.answer}
                </p>
              ) : (
                <p className="mt-4 border-t border-neutral-100 pt-3 text-[13px] text-neutral-400">먼저 머릿속으로 떠올려 보세요.</p>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-none gap-2">
            {shown ? (
              <>
                <button type="button" onClick={() => mark(false)} className="flex-1 rounded-2xl border-[1.5px] border-neutral-300 bg-white py-3 text-[15px] font-bold text-neutral-700 active:bg-neutral-100" data-testid="quiz-no">
                  몰랐어요
                </button>
                <button type="button" onClick={() => mark(true)} className="flex-1 rounded-2xl bg-forest py-3 text-[15px] font-bold text-white active:bg-forest-dark" data-testid="quiz-ok">
                  알았어요
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setShown(true)} className="flex-1 rounded-2xl bg-forest py-3 text-[15px] font-bold text-white active:bg-forest-dark" data-testid="quiz-show">
                답 보기
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** 이 책에서 AI에게 물어 받아 둔 답 모아보기 + 퀴즈 */
export default function AnswersPanel({ bookId, bookTitle, answers, onGo, onClose }: { bookId: string; bookTitle: string; answers: AiAnswer[]; /** 본문의 그 문장으로(재배열 보기에서만) */ onGo?: (a: AiAnswer) => void; onClose: () => void }) {
  const [quiz, setQuiz] = useState<AiAnswer[] | null>(null)
  const [waiting, setWaiting] = useState<PendingAsk | null>(null)
  useEffect(() => {
    const p = getPending()
    setWaiting(p && p.bookId === bookId ? p : null)
  }, [bookId, answers])
  const sorted = useMemo(() => [...answers].sort((a, b) => b.createdAt - a.createdAt), [answers])

  return (
    <div className="fixed inset-0 z-[64] flex flex-col bg-paper" role="dialog" aria-label="AI 답 모아보기" data-testid="answers-panel" style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
      <header className="flex flex-none items-center gap-1 px-2 py-2">
        <button type="button" onClick={quiz ? () => setQuiz(null) : onClose} aria-label={quiz ? '모아보기로' : '책으로 돌아가기'} className="rounded-xl p-2 text-forest active:bg-neutral-100" data-testid="answers-back">
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[17px] font-bold text-ink">
            <Sparkles size={17} className="text-forest" /> {quiz ? 'AI 답 퀴즈' : `AI 답 ${answers.length}`}
          </p>
          <p className="truncate text-[12px] text-neutral-500">{bookTitle}</p>
        </div>
        {!quiz && answers.length > 0 && (
          <button type="button" onClick={() => setQuiz(answers)} className="flex flex-none items-center gap-1.5 rounded-full bg-forest px-3.5 py-2 text-[13px] font-bold text-white active:bg-forest-dark" data-testid="answers-quiz">
            <GraduationCap size={16} /> 퀴즈 풀기
          </button>
        )}
      </header>

      {quiz ? (
        <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4">
          <Quiz answers={quiz} onClose={() => setQuiz(null)} />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          <div className="mx-auto max-w-xl space-y-2.5 pb-4">
            {waiting && (
              <section className="rounded-2xl border-[1.5px] border-forest/40 bg-forest-soft/40 p-3" data-testid="answers-waiting">
                <p className="text-[12px] font-bold text-forest">답을 기다리는 질문 · {waiting.q}</p>
                <p className="mt-1 font-serif text-[15px] font-bold text-ink">“{waiting.phrase}”</p>
                <div className="mt-2">
                  <AnswerTake pending={waiting} strong onSaved={() => setWaiting(null)} />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPending(null)
                    setWaiting(null)
                  }}
                  className="mt-1.5 w-full py-1.5 text-[12px] font-bold text-neutral-500"
                >
                  이 질문은 그만두기
                </button>
              </section>
            )}
            {sorted.map((a) => (
              <AnswerCard key={a.id} a={a} clamp onGo={onGo && a.para !== undefined ? () => onGo(a) : undefined} />
            ))}
            {!sorted.length && !waiting && (
              <p className="px-4 py-16 text-center text-[14px] leading-relaxed text-neutral-500" data-testid="answers-empty">
                아직 받아 둔 AI 답이 없어요.
                <br />
                본문에서 단어나 문장을 눌러 「AI에게 묻기」로 보내고, 답을 복사해 와서 저장해 보세요.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
