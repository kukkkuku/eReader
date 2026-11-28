import { useRef, useState } from 'react'
import { Check, GraduationCap, Lightbulb, RotateCcw, Volume2, X } from 'lucide-react'
import { putWord } from '../lib/db'
import { pronounce } from '../lib/speak'
import { answerOf, blankOut, dueQueue, grade, isCorrect, nextDueText, type Grade } from '../lib/srs'
import type { WordRecord } from '../lib/types'
import LetterBoxes, { splitTarget } from './LetterBoxes'
import Sentence from './Sentence'

const MAX_RETRY = 2 // 한 세션에서 틀린 단어를 다시 내는 최대 횟수

export type StudyMode = 'meaning' | 'cloze'

function shuffled<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

interface Props {
  words: WordRecord[]
  mode: StudyMode
  /** true면 복습 일정과 상관없이 전체에서 골라 연습(일정은 바뀌지 않음) */
  practice: boolean
  /** 끝나거나 그만둘 때, 이번 복습으로 바뀐 단어들을 함께 돌려준다 */
  onExit: (changed: WordRecord[]) => void
}

export default function Study({ words, mode, practice, onExit }: Props) {
  const [phase, setPhase] = useState<'session' | 'done'>('session')
  const [queue, setQueue] = useState<WordRecord[]>(() => (practice ? shuffled(words).slice(0, 20) : dueQueue(words, Date.now(), 20)))
  const [idx, setIdx] = useState(0)
  const [shown, setShown] = useState(false) // 뜻 맞히기: 정답 공개 여부
  // 빈칸 채우기: 한 글자씩 친 글자 · 힌트로 공개한 칸 · 쓴 힌트 수 · 영어 뜻 힌트 공개 여부
  const [typed, setTyped] = useState('')
  const [revealed, setRevealed] = useState<number[]>([])
  const [hints, setHints] = useState(0)
  const [showDef, setShowDef] = useState(false)
  const boxInput = useRef<HTMLInputElement>(null)
  const [checked, setChecked] = useState<null | { ok: boolean }>(null)
  // 처음 시도의 결과(기록은 이것으로 남긴다)와 「다시 하기」 횟수
  const [first, setFirst] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [tally, setTally] = useState({ good: 0, again: 0 })
  const [retries, setRetries] = useState<Record<string, number>>({})
  const [voiceMsg, setVoiceMsg] = useState('')
  const changed = useRef(new Map<string, WordRecord>())

  const cur = phase === 'session' ? queue[idx] : undefined

  const play = (w: WordRecord) => {
    setVoiceMsg('')
    void pronounce(w.word, w.audio).then((r) => {
      if (r.how === 'none') setVoiceMsg(`소리를 내지 못했어요: ${r.reason}.`)
    })
  }

  const answer = async (g: Grade) => {
    if (!cur) return
    const updated = grade(cur, g, Date.now())
    if (!practice) {
      await putWord(updated) // 연습 모드는 복습 일정을 바꾸지 않는다
      changed.current.set(updated.key, updated)
    }
    setTally((t) => (g === 'again' ? { ...t, again: t.again + 1 } : { ...t, good: t.good + 1 }))
    let q = queue
    if (g === 'again' && (retries[cur.key] ?? 0) < MAX_RETRY) {
      q = [...queue, practice ? cur : updated] // 틀린 단어는 이번 복습 끝에 한 번 더
      setQueue(q)
      setRetries((r) => ({ ...r, [cur.key]: (r[cur.key] ?? 0) + 1 }))
    }
    setShown(false)
    setTyped('')
    setRevealed([])
    setHints(0)
    setShowDef(false)
    setChecked(null)
    setFirst(null)
    setAttempt(0)
    setVoiceMsg('')
    if (idx + 1 >= q.length) setPhase('done')
    else setIdx(idx + 1)
  }

  // ----- 빈칸 채우기 도우미 -----
  const target = cur ? answerOf(cur) : ''
  const { parts, n: slotCount } = splitTarget(target)
  const freeSlots: number[] = []
  for (let i = 0; i < slotCount; i++) if (!revealed.includes(i)) freeSlots.push(i)
  const complete = !!cur && typed.length === freeSlots.length
  const answerString = parts
    .map((p) => (p.slot === null ? p.ch : revealed.includes(p.slot) ? p.ch : typed[freeSlots.indexOf(p.slot)] ?? ''))
    .join('')
  const canHint = !!cur && (freeSlots.length > 1 || (!showDef && !!cur.enDef))

  const check = () => {
    if (!cur || checked || !complete) return
    const ok = isCorrect(answerString, cur)
    setChecked({ ok })
    setFirst((f) => f ?? ok)
  }

  /** 모르겠어요: 틀린 것으로 보고 정답을 보여 준다 */
  const giveUp = () => {
    setChecked({ ok: false })
    setFirst((f) => f ?? false)
  }

  /** 다시 하기: 같은 단어를 입력칸을 비우고 다시 쳐 본다. 연습이라 복습 기록은 처음 시도의 결과로 남는다. */
  const redo = () => {
    setChecked(null)
    setTyped('')
    setRevealed([])
    setHints(0)
    setShowDef(false)
    setAttempt((a) => a + 1)
  }

  /** 힌트: 첫 글자 → 영어 뜻 → 다음 글자들(하나씩). 쓸수록 정답을 알려 주므로 맞혀도 「헷갈렸어요」로 기록한다. */
  const useHint = () => {
    if (!cur || checked) return
    const defTurn = hints === 1 && !showDef && !!cur.enDef
    if (defTurn || (freeSlots.length <= 1 && !showDef && cur.enDef)) {
      setShowDef(true)
    } else if (freeSlots.length > 1) {
      setRevealed([...revealed, freeSlots[0]])
      setTyped((t) => t.slice(0, freeSlots.length - 1))
    } else return
    setHints((h) => h + 1)
    // 버튼을 눌러도 키보드가 닫히지 않게 입력창으로 포커스를 되돌린다(클릭 처리 안에서 불러야 아이폰에서 먹는다)
    boxInput.current?.focus()
  }

  const maskedDef = cur?.enDef
    ? cur.enDef.replace(new RegExp(`\\b${(cur.word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'gi'), '＿＿＿')
    : ''

  // ---------- 끝 ----------
  if (phase === 'done' || queue.length === 0) {
    const all = tally.good + tally.again
    return (
      <div className="rounded-3xl border border-neutral-200 bg-paper px-6 py-10 text-center" data-testid="study-done">
        <GraduationCap className="mx-auto mb-3 text-forest" size={40} />
        <p className="text-xl font-bold">{queue.length === 0 ? '복습할 단어가 없어요' : '수고했어요!'}</p>
        {queue.length > 0 && (
          <p className="mt-2 text-neutral-600">
            {all}번 답해서 <b className="text-forest">{tally.good}번 맞혔어요</b>
            {tally.again > 0 && ` (틀린 ${tally.again}번은 이번 복습 안에서 한 번 더 풀었어요)`}
          </p>
        )}
        {queue.length > 0 && !practice && nextDueText(words, Date.now()) && (
          <p className="mt-1 text-sm text-neutral-500">다음 복습은 {nextDueText(words, Date.now())}이에요.</p>
        )}
        {practice && <p className="mt-1 text-sm text-neutral-500">연습 모드라서 복습 일정은 바뀌지 않았어요.</p>}
        <button type="button" onClick={() => onExit([...changed.current.values()])} className="mt-6 rounded-2xl bg-forest px-8 py-3 font-bold text-white">
          단어장으로
        </button>
      </div>
    )
  }

  // ---------- 복습 중 ----------
  if (!cur) return null
  const progress = Math.round((idx / queue.length) * 100)

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => onExit([...changed.current.values()])} aria-label="복습 그만하기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
          <X size={22} />
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-forest-soft">
          <div className="h-full bg-forest transition-all" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-sm tabular-nums text-neutral-500">
          {idx + 1} / {queue.length}
        </span>
      </div>

      <div className="rounded-3xl border border-neutral-200 bg-paper p-5" data-testid="study-card">
        {mode === 'meaning' ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="break-words text-3xl font-bold">{cur.word}</p>
                {cur.phonetic && <p className="text-neutral-500">{cur.phonetic}</p>}
              </div>
              <button type="button" onClick={() => play(cur)} aria-label="발음 듣기" className="flex-none rounded-full bg-forest-soft p-3 text-forest">
                <Volume2 size={22} />
              </button>
            </div>
            <p className="mt-4 rounded-xl bg-paper px-3 py-2.5 font-serif text-[15px] leading-relaxed text-neutral-700">
              <Sentence text={cur.sentence} word={cur.tapped} />
            </p>
            {voiceMsg && <p className="mt-2 text-xs text-amber-700">{voiceMsg}</p>}

            {!shown ? (
              <button type="button" onClick={() => setShown(true)} data-testid="study-reveal" className="mt-5 w-full rounded-2xl border-2 border-forest py-3.5 font-bold text-forest">
                정답 보기
              </button>
            ) : (
              <div className="mt-5" data-testid="study-answer">
                <div className="rounded-xl bg-forest-soft px-4 py-3">
                  <p className="text-xl font-bold text-forest">{cur.ko || '(한국어 뜻 없음)'}</p>
                  {cur.koOther && cur.koOther.length > 0 && <p className="text-sm text-neutral-600">다른 뜻: {cur.koOther.join(' · ')}</p>}
                  {cur.enDef && <p className="mt-1.5 text-sm leading-snug text-neutral-700">{cur.enDef}</p>}
                  {cur.sentenceKo && <p className="mt-2 border-t border-forest/15 pt-2 text-sm leading-relaxed">{cur.sentenceKo}</p>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => void answer('again')} data-testid="g-again" className="rounded-2xl bg-red-50 py-3.5 text-sm font-bold text-red-700">
                    몰랐어요
                  </button>
                  <button type="button" onClick={() => void answer('hard')} data-testid="g-hard" className="rounded-2xl bg-amber-50 py-3.5 text-sm font-bold text-amber-700">
                    헷갈렸어요
                  </button>
                  <button type="button" onClick={() => void answer('good')} data-testid="g-good" className="rounded-2xl bg-forest py-3.5 text-sm font-bold text-white">
                    알았어요
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-xs font-semibold text-neutral-400">빈칸에 들어갈 단어는?</p>
            <p className="mt-2 rounded-xl bg-paper px-3 py-3 font-serif text-[16px] leading-relaxed text-neutral-700" data-testid="cloze-sentence">
              {checked ? <Sentence text={cur.sentence} word={cur.tapped} /> : blankOut(cur.sentence, cur)}
            </p>

            {/* 힌트 */}
            <div className="mt-3 space-y-1 text-[15px] leading-snug" data-testid="hints">
              <p className="text-forest">
                <b>힌트</b> · {cur.ko || cur.enDef ? cur.ko || '아래 영어 뜻을 보세요' : '뜻 정보가 없어요'}
                {cur.pos && <span className="ml-1.5 rounded-full bg-forest-soft px-1.5 py-0.5 text-xs font-semibold">{cur.pos}</span>}
              </p>
              {(showDef || (!cur.ko && cur.enDef)) && maskedDef && (
                <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900" data-testid="def-hint">
                  영어 뜻 · {maskedDef}
                </p>
              )}
            </div>

            {/* 글자 칸 = 입력칸 */}
            <div className="mt-4">
              <LetterBoxes target={target} typed={typed} revealed={revealed} onTyped={setTyped} onSubmit={check} checked={!!checked} inputRef={boxInput} />
              <p className="mt-2 text-center text-sm text-neutral-400">
                {slotCount}글자
                {hints > 0 && <span className="ml-2 text-amber-700" data-testid="hintcount">힌트 {hints}개 사용</span>}
                {attempt > 0 && (
                  <span className="ml-2 text-neutral-500" data-testid="retry-note">
                    연습 중 · 기록은 처음 결과 그대로예요
                  </span>
                )}
              </p>
            </div>

            {!checked ? (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={useHint}
                  disabled={!canHint}
                  data-testid="hint-btn"
                  className="flex flex-none items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 font-semibold text-amber-800 disabled:opacity-40"
                >
                  <Lightbulb size={18} />
                  힌트
                </button>
                <button type="button" onClick={giveUp} className="flex-1 rounded-2xl border border-neutral-300 py-3 font-semibold text-neutral-600">
                  모르겠어요
                </button>
                <button
                  type="button"
                  onClick={check}
                  disabled={!complete}
                  data-testid="cloze-check"
                  className="flex-[1.4] rounded-2xl bg-forest py-3 font-bold text-white disabled:opacity-40"
                >
                  확인
                </button>
              </div>
            ) : (
              <div className="mt-4" data-testid="cloze-result">
                <div className={`flex items-center gap-2 rounded-xl px-4 py-3 ${checked.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`}>
                  {checked.ok ? <Check size={20} /> : <X size={20} />}
                  <span className="font-bold">
                    {checked.ok ? '정답이에요!' : '정답은 '}
                    {!checked.ok && <span className="text-xl">{answerOf(cur)}</span>}
                  </span>
                  <button type="button" onClick={() => play(cur)} aria-label="발음 듣기" className="ml-auto rounded-full bg-white/70 p-2">
                    <Volume2 size={18} />
                  </button>
                </div>
                {checked.ok && first !== false && hints > 0 && <p className="mt-2 text-xs text-amber-700">힌트를 써서 「헷갈렸어요」로 기록해요. 다음에 또 나와요.</p>}
                {checked.ok && first === false && (
                  <p className="mt-2 text-xs text-neutral-500" data-testid="practice-note">
                    잘했어요! 연습이라 기록은 처음 결과(틀림)로 남아요. 다음에 또 나와요.
                  </p>
                )}
                {voiceMsg && <p className="mt-2 text-xs text-amber-700">{voiceMsg}</p>}
                <div className="mt-3 flex gap-2">
                  {!checked.ok && (
                    <button
                      type="button"
                      onClick={redo}
                      data-testid="cloze-redo"
                      className="flex flex-none items-center gap-1.5 rounded-2xl border-2 border-forest/40 px-5 py-3.5 font-bold text-forest active:bg-forest-soft"
                    >
                      <RotateCcw size={18} />
                      다시 하기
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void answer(first === false || !checked.ok ? 'again' : hints > 0 ? 'hard' : 'good')}
                    data-testid="cloze-next"
                    className="flex-1 rounded-2xl bg-forest py-3.5 font-bold text-white"
                  >
                    다음
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
