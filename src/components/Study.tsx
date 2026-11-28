import { useCallback, useEffect, useState } from 'react'
import { Check, GraduationCap, Volume2, X } from 'lucide-react'
import { listWords, putWord } from '../lib/db'
import { pronounce } from '../lib/speak'
import { blankOut, dueQueue, grade, isCorrect, isDue, isMastered, isNew, nextDueText, type Grade } from '../lib/srs'
import type { WordRecord } from '../lib/types'
import Sentence from './Sentence'

type Mode = 'meaning' | 'cloze'
type Phase = 'overview' | 'session' | 'done'

const MAX_RETRY = 2 // 한 세션에서 틀린 단어를 다시 내는 최대 횟수

export default function Study({ onStats }: { onStats: (due: number) => void }) {
  const [words, setWords] = useState<WordRecord[] | null>(null)
  const [phase, setPhase] = useState<Phase>('overview')
  const [mode, setMode] = useState<Mode>('meaning')
  const [queue, setQueue] = useState<WordRecord[]>([])
  const [idx, setIdx] = useState(0)
  const [shown, setShown] = useState(false) // 뜻 맞히기: 정답 공개 여부
  const [input, setInput] = useState('') // 빈칸 채우기: 입력
  const [checked, setChecked] = useState<null | { ok: boolean }>(null)
  const [tally, setTally] = useState({ good: 0, again: 0 })
  const [retries, setRetries] = useState<Record<string, number>>({})
  const [voiceMsg, setVoiceMsg] = useState('')

  const reload = useCallback(() => {
    void listWords().then((w) => {
      setWords(w)
      onStats(w.filter((x) => isDue(x, Date.now())).length)
    })
  }, [onStats])
  useEffect(reload, [reload])

  const now = Date.now()
  const total = words?.length ?? 0
  const dueCount = words?.filter((w) => isDue(w, now)).length ?? 0
  const newCount = words?.filter(isNew).length ?? 0
  const masteredCount = words?.filter(isMastered).length ?? 0

  const start = () => {
    if (!words) return
    const q = dueQueue(words, Date.now(), 20)
    if (!q.length) return
    setQueue(q)
    setIdx(0)
    setShown(false)
    setInput('')
    setChecked(null)
    setTally({ good: 0, again: 0 })
    setRetries({})
    setVoiceMsg('')
    setPhase('session')
  }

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
    await putWord(updated)
    setTally((t) => (g === 'again' ? { ...t, again: t.again + 1 } : { ...t, good: t.good + 1 }))
    let q = queue
    if (g === 'again' && (retries[cur.key] ?? 0) < MAX_RETRY) {
      q = [...queue, updated] // 틀린 단어는 이번 세션 끝에 한 번 더
      setQueue(q)
      setRetries((r) => ({ ...r, [cur.key]: (r[cur.key] ?? 0) + 1 }))
    }
    setShown(false)
    setInput('')
    setChecked(null)
    setVoiceMsg('')
    if (idx + 1 >= q.length) {
      setPhase('done')
      reload()
    } else setIdx(idx + 1)
  }

  const check = () => {
    if (!cur || checked) return
    setChecked({ ok: isCorrect(input, cur) })
  }

  if (words === null) return null

  // ---------- 개요 ----------
  if (phase === 'overview') {
    return (
      <div>
        <header className="mb-4">
          <h1 className="text-3xl font-bold text-forest">학습</h1>
        </header>

        {total === 0 ? (
          <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
            <GraduationCap className="mx-auto mb-3 text-forest" size={36} />
            <p className="font-semibold">복습할 단어가 없어요</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-500">책을 읽으면서 단어를 누르면 단어장에 쌓이고, 여기서 복습할 수 있어요.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['오늘 복습', dueCount],
                ['새 단어', newCount],
                ['외운 단어', masteredCount],
              ].map(([label, n]) => (
                <div key={label as string} className="rounded-2xl border border-neutral-200 bg-white py-4">
                  <p className="text-2xl font-bold text-forest">{n}</p>
                  <p className="text-xs text-neutral-500">{label}</p>
                </div>
              ))}
            </div>

            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-semibold text-neutral-600">방식</legend>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['meaning', '뜻 맞히기', '단어를 보고 뜻을 떠올려요'],
                    ['cloze', '빈칸 채우기', '문장의 빈칸에 단어를 써요'],
                  ] as const
                ).map(([m, t, d]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    aria-pressed={mode === m}
                    className={`rounded-2xl border px-3 py-3 text-left ${mode === m ? 'border-forest bg-forest-soft' : 'border-neutral-200 bg-white'}`}
                  >
                    <span className="block font-bold text-forest">{t}</span>
                    <span className="block text-xs text-neutral-500">{d}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={start}
              disabled={dueCount === 0}
              data-testid="study-start"
              className="mt-5 w-full rounded-2xl bg-forest py-4 text-lg font-bold text-white disabled:bg-neutral-300"
            >
              {dueCount > 0 ? `복습 시작 (${Math.min(dueCount, 20)}개)` : '오늘 복습을 모두 마쳤어요'}
            </button>
            {dueCount === 0 && nextDueText(words, now) && (
              <p className="mt-2 text-center text-sm text-neutral-500">다음 복습은 {nextDueText(words, now)}이에요.</p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-neutral-400">
              맞히면 간격이 1일 → 3일 → 7일 → 14일 → 30일로 늘어나고, 틀리면 이번 복습 끝에 다시 나와요. 한 번에 최대 20개씩 해요.
            </p>
          </>
        )}
      </div>
    )
  }

  // ---------- 끝 ----------
  if (phase === 'done') {
    const all = tally.good + tally.again
    return (
      <div className="rounded-3xl border border-neutral-200 bg-white px-6 py-10 text-center" data-testid="study-done">
        <GraduationCap className="mx-auto mb-3 text-forest" size={40} />
        <p className="text-xl font-bold">수고했어요!</p>
        <p className="mt-2 text-neutral-600">
          {all}번 답해서 <b className="text-forest">{tally.good}번 맞혔어요</b>
          {tally.again > 0 && ` (틀린 ${tally.again}번은 이번 복습 안에서 한 번 더 풀었어요)`}
        </p>
        {words && nextDueText(words, Date.now()) && <p className="mt-1 text-sm text-neutral-500">다음 복습은 {nextDueText(words, Date.now())}이에요.</p>}
        <button type="button" onClick={() => setPhase('overview')} className="mt-6 rounded-2xl bg-forest px-8 py-3 font-bold text-white">
          확인
        </button>
      </div>
    )
  }

  // ---------- 복습 중 ----------
  if (!cur) return null
  const hint = cur.ko || cur.enDef || ''
  const progress = Math.round((idx / queue.length) * 100)

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => { setPhase('overview'); reload() }} aria-label="복습 그만하기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
          <X size={22} />
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-forest-soft">
          <div className="h-full bg-forest transition-all" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-sm tabular-nums text-neutral-500">
          {idx + 1} / {queue.length}
        </span>
      </div>

      <div className="rounded-3xl border border-neutral-200 bg-white p-5" data-testid="study-card">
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
              {checked ? <Sentence text={cur.sentence} word={cur.tapped} /> : blankOut(cur.sentence, cur.tapped)}
            </p>
            {hint && <p className="mt-3 text-[15px] leading-snug text-forest"><b>힌트</b> · {hint}</p>}
            <p className="mt-1 text-sm text-neutral-500">
              {cur.tapped[0]}
              {' _'.repeat(Math.max(0, cur.tapped.length - 1))} ({cur.tapped.length}글자)
            </p>

            {!checked ? (
              <form
                className="mt-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  check()
                }}
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="영어 단어 입력"
                  data-testid="cloze-input"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-3 text-[17px]"
                />
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setChecked({ ok: false })} className="flex-1 rounded-2xl border border-neutral-300 py-3 font-semibold text-neutral-600">
                    모르겠어요
                  </button>
                  <button type="submit" disabled={!input.trim()} data-testid="cloze-check" className="flex-[2] rounded-2xl bg-forest py-3 font-bold text-white disabled:opacity-40">
                    확인
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4" data-testid="cloze-result">
                <div className={`flex items-center gap-2 rounded-xl px-4 py-3 ${checked.ok ? 'bg-forest-soft text-forest' : 'bg-red-50 text-red-700'}`}>
                  {checked.ok ? <Check size={20} /> : <X size={20} />}
                  <span className="font-bold">{checked.ok ? '정답이에요!' : '정답은 '}{!checked.ok && <span className="text-xl">{cur.tapped}</span>}</span>
                  <button type="button" onClick={() => play(cur)} aria-label="발음 듣기" className="ml-auto rounded-full bg-white/70 p-2">
                    <Volume2 size={18} />
                  </button>
                </div>
                {voiceMsg && <p className="mt-2 text-xs text-amber-700">{voiceMsg}</p>}
                <button
                  type="button"
                  onClick={() => void answer(checked.ok ? 'good' : 'again')}
                  data-testid="cloze-next"
                  className="mt-3 w-full rounded-2xl bg-forest py-3.5 font-bold text-white"
                >
                  다음
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
