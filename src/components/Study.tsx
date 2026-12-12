import { useEffect, useRef, useState } from 'react'
import { Check, Flame, GraduationCap, Lightbulb, RotateCcw, Turtle, Volume2, X } from 'lucide-react'
import { putWord } from '../lib/db'
import { pronounce } from '../lib/speak'
import { answerOf, blankOut, boxOf, dueQueue, grade, isCorrect, isNew, type Grade } from '../lib/srs'
import { posKind, DISTRACTORS, type PosKind } from '../lib/distractors'
import { recordStudyDay } from '../lib/streak'
import { cleanKo } from '../lib/util'
import type { WordRecord } from '../lib/types'
import LetterBoxes, { splitTarget } from './LetterBoxes'
import Sentence from './Sentence'

const MAX_RETRY = 2 // 한 세션에서 틀린 단어를 다시 내는 최대 횟수

/** 복습 방식: 섞어서 · 뜻 고르기(4지선다) · 듣고 쓰기 · 빈칸 채우기 · 뜻 맞히기(카드) */
export type StudyMode = 'mixed' | 'choice' | 'listen' | 'cloze' | 'meaning'
type Kind = Exclude<StudyMode, 'mixed'>

/** 한 문제: 단어 · 문제 방식 · (뜻 고르기면) 섞인 보기 */
interface Item {
  w: WordRecord
  kind: Kind
  opts?: string[]
}

function shuffled<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 뜻 고르기 보기: 정답 + 오답 3개. 오답은 내 단어장의 다른 뜻(같은 품사 우선)에서 고르고, 모자라면 흔한 단어의 뜻으로 채운다. 한국어 뜻이 없는 단어면 null */
const meaningParts = (k: string) => k.split(/[,;·/]+/).map((x) => x.replace(/[~\s]/g, '')).filter(Boolean)
function choiceOptions(w: WordRecord, all: WordRecord[]): string[] | null {
  const own = cleanKo(w.ko)
  if (!own) return null
  const ownParts = meaningParts(own)
  // 정답과 같거나 겹치는 뜻은 오답으로 쓰지 않는다
  const clash = (k: string) => meaningParts(k).some((a) => ownParts.some((b) => a === b || (a.length > 1 && b.length > 1 && (a.includes(b) || b.includes(a)))))
  const kind = posKind(w.pos)
  const mine = new Map<string, PosKind>()
  for (const x of all) {
    const k = cleanKo(x.ko)
    if (x.key !== w.key && k && !clash(k) && !mine.has(k)) mine.set(k, posKind(x.pos))
  }
  const mineList = [...mine.entries()]
  const bank = (kd: PosKind) => shuffled(DISTRACTORS[kd]).filter((k) => !clash(k) && !mine.has(k))
  const ordered = [
    ...shuffled(mineList.filter(([, kd]) => kd === kind)).map(([k]) => k),
    ...bank(kind),
    ...shuffled(mineList.filter(([, kd]) => kd !== kind)).map(([k]) => k),
    ...bank(kind === 'noun' ? 'adj' : 'noun'),
  ]
  const picks: string[] = []
  for (const k of ordered) if (picks.length < 3 && !picks.includes(k)) picks.push(k)
  return picks.length < 3 ? null : shuffled([own, ...picks])
}

/** 섞어서: 새 단어 · 아직 약한 단어는 쉬운 방식(뜻 고르기), 익숙해질수록 직접 쓰는 방식으로 올린다 */
function pickKind(w: WordRecord): Kind {
  const h = [...w.key].reduce((a, c) => a + c.charCodeAt(0), 0) + (w.reps ?? 0)
  const b = boxOf(w)
  if (isNew(w) || b <= 1) return w.ko ? 'choice' : 'cloze'
  if (b <= 3) return h % 2 ? 'listen' : 'cloze'
  return h % 2 ? 'cloze' : 'listen'
}

function build(list: WordRecord[], mode: StudyMode, all: WordRecord[]): Item[] {
  return list.map((w0) => {
    const w: WordRecord = { ...w0, ko: cleanKo(w0.ko) || undefined } // 뜻에 붙은 영어 낱말 · 마침표를 뗀 뜻으로 보여 준다
    let kind: Kind = mode === 'mixed' ? pickKind(w) : mode
    let opts: string[] | undefined
    if (kind === 'choice') {
      opts = choiceOptions(w, all) ?? undefined
      if (!opts) kind = mode === 'mixed' ? 'cloze' : 'meaning' // 보기를 만들 수 없으면 다른 방식으로
    }
    return { w, kind, opts }
  })
}

const KIND_LABEL: Record<Kind, string> = { choice: '뜻 고르기', listen: '듣고 쓰기', cloze: '빈칸 채우기', meaning: '뜻 맞히기' }

interface Props {
  words: WordRecord[]
  mode: StudyMode
  /** true면 복습 일정과 상관없이 전체에서 골라 연습(일정은 바뀌지 않음) */
  practice: boolean
  /** 직접 정한 단어들(전체 · 고른 단어)로 복습할 때: 이 목록으로 문제를 만든다(없으면 오늘 복습 일정 · 연습 규칙) */
  list?: WordRecord[]
  /** 끝나거나 그만둘 때, 이번 복습으로 바뀐 단어들을 함께 돌려준다(openKey가 있으면 그 단어의 자세히 화면을 연다) */
  onExit: (changed: WordRecord[], openKey?: string) => void
}

export default function Study({ words, mode, practice, list, onExit }: Props) {
  const [phase, setPhase] = useState<'session' | 'done'>('session')
  const [isPractice, setIsPractice] = useState(practice)
  const [queue, setQueue] = useState<Item[]>(() => build(list ? shuffled(list).slice(0, 100) : practice ? shuffled(words).slice(0, 20) : dueQueue(words, Date.now(), 20), mode, words))
  const [idx, setIdx] = useState(0)
  const [shown, setShown] = useState(false) // 뜻 맞히기: 정답 공개 여부
  const [picked, setPicked] = useState<number | null>(null) // 뜻 고르기: 고른 보기
  // 빈칸 채우기 · 듣고 쓰기: 한 글자씩 친 글자 · 힌트로 공개한 칸 · 쓴 힌트 수 · 영어 뜻 힌트 · (듣고 쓰기) 한국어 뜻 힌트 공개 여부
  const [typed, setTyped] = useState('')
  const [revealed, setRevealed] = useState<number[]>([])
  const [hints, setHints] = useState(0)
  const [showDef, setShowDef] = useState(false)
  const [showKo, setShowKo] = useState(false)
  const boxInput = useRef<HTMLInputElement>(null)
  const [checked, setChecked] = useState<null | { ok: boolean }>(null)
  // 처음 시도의 결과(기록은 이것으로 남긴다)와 「다시 하기」 횟수
  const [first, setFirst] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [retries, setRetries] = useState<Record<string, number>>({})
  const [voiceMsg, setVoiceMsg] = useState('')
  const [combo, setCombo] = useState(0) // 연속 정답
  const [bestCombo, setBestCombo] = useState(0)
  const [streak, setStreak] = useState(0) // 연속 복습일
  const changed = useRef(new Map<string, WordRecord>())
  // 이번 세션의 결과(단어별 처음 답 · 틀린 단어 · 단계가 오른 수)
  const firstRef = useRef(new Map<string, boolean>())
  const missedRef = useRef(new Map<string, WordRecord>())
  const upsRef = useRef(0)

  const item: Item | undefined = phase === 'session' ? queue[idx] : undefined
  const cur = item?.w
  const kind: Kind = item?.kind ?? 'meaning'
  const typing = kind === 'cloze' || kind === 'listen'

  const play = (w: WordRecord, slow = false, quiet = false) => {
    if (!quiet) setVoiceMsg('')
    const phrase = !!w.phraseWords && w.phraseWords.length > 1
    void pronounce(kind === 'listen' ? answerOf(w) : w.word, phrase ? undefined : w.audio, slow).then((r) => {
      if (!quiet && r.how === 'none') setVoiceMsg(`소리를 내지 못했어요: ${r.reason}.`)
    })
  }

  // 듣고 쓰기: 문제가 나오면 한 번 자동으로 읽어 준다(브라우저가 막으면 소리 버튼을 누르면 된다)
  useEffect(() => {
    if (phase !== 'session' || kind !== 'listen' || !cur) return
    const t = window.setTimeout(() => play(cur, false, true), 300)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, phase, queue.length])

  const resetCard = () => {
    setShown(false)
    setPicked(null)
    setTyped('')
    setRevealed([])
    setHints(0)
    setShowDef(false)
    setShowKo(false)
    setChecked(null)
    setFirst(null)
    setAttempt(0)
    setVoiceMsg('')
  }

  const finish = () => {
    setStreak(recordStudyDay())
    setPhase('done')
  }

  const answer = async (g: Grade) => {
    if (!cur || !item) return
    const updated = grade(cur, g, Date.now())
    if (!isPractice) {
      await putWord(updated) // 연습 모드는 복습 일정을 바꾸지 않는다
      changed.current.set(updated.key, updated)
    }
    if (!firstRef.current.has(cur.key)) {
      firstRef.current.set(cur.key, g !== 'again')
      if (!isPractice && boxOf(updated) > boxOf(cur)) upsRef.current++
    }
    if (g === 'again') missedRef.current.set(cur.key, cur)
    const nc = g === 'good' ? combo + 1 : g === 'again' ? 0 : combo
    setCombo(nc)
    setBestCombo((b) => Math.max(b, nc))
    let q = queue
    if (g === 'again' && (retries[cur.key] ?? 0) < MAX_RETRY) {
      q = [...queue, { ...item, w: isPractice ? cur : updated, opts: item.opts ? shuffled(item.opts) : undefined }] // 틀린 단어는 이번 복습 끝에 한 번 더
      setQueue(q)
      setRetries((r) => ({ ...r, [cur.key]: (r[cur.key] ?? 0) + 1 }))
    }
    resetCard()
    if (idx + 1 >= q.length) finish()
    else setIdx(idx + 1)
  }

  /** 틀린 단어만 다시 풀기(연습이라 복습 일정은 바뀌지 않는다) */
  const restartWith = (list: WordRecord[]) => {
    firstRef.current = new Map()
    missedRef.current = new Map()
    upsRef.current = 0
    setIsPractice(true)
    setQueue(build(shuffled(list), mode, words))
    setIdx(0)
    setRetries({})
    setCombo(0)
    setBestCombo(0)
    resetCard()
    setPhase('session')
  }

  // ----- 쓰기(빈칸 채우기 · 듣고 쓰기) 도우미 -----
  const target = cur ? answerOf(cur) : ''
  const { parts, n: slotCount } = splitTarget(target)
  const freeSlots: number[] = []
  for (let i = 0; i < slotCount; i++) if (!revealed.includes(i)) freeSlots.push(i)
  const complete = !!cur && typed.length === freeSlots.length
  const answerString = parts
    .map((p) => (p.slot === null ? p.ch : revealed.includes(p.slot) ? p.ch : typed[freeSlots.indexOf(p.slot)] ?? ''))
    .join('')
  const needKo = kind === 'listen' && !showKo && !!cur?.ko // 듣고 쓰기의 첫 힌트는 한국어 뜻
  const canHint = !!cur && (needKo || freeSlots.length > 1 || (!showDef && !!cur.enDef))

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
    setShowKo(false)
    setAttempt((a) => a + 1)
  }

  /** 힌트: (듣고 쓰기는 한국어 뜻 →) 첫 글자 → 영어 뜻 → 다음 글자들(하나씩). 쓸수록 정답을 알려 주므로 맞혀도 「헷갈렸어요」로 기록한다. */
  const useHint = () => {
    if (!cur || checked) return
    if (needKo) {
      setShowKo(true)
    } else {
      const h = hints - (kind === 'listen' && cur.ko ? 1 : 0)
      const defTurn = h === 1 && !showDef && !!cur.enDef
      if (defTurn || (freeSlots.length <= 1 && !showDef && cur.enDef)) {
        setShowDef(true)
      } else if (freeSlots.length > 1) {
        setRevealed([...revealed, freeSlots[0]])
        setTyped((t) => t.slice(0, freeSlots.length - 1))
      } else return
    }
    setHints((h) => h + 1)
    // 버튼을 눌러도 키보드가 닫히지 않게 입력창으로 포커스를 되돌린다(클릭 처리 안에서 불러야 아이폰에서 먹는다)
    boxInput.current?.focus()
  }

  const maskedDef = cur?.enDef
    ? cur.enDef.replace(new RegExp(`\\b${(cur.word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'gi'), '＿＿＿')
    : ''

  // ---------- 끝 ----------
  if (phase === 'done' || queue.length === 0) {
    const total = firstRef.current.size
    const right = [...firstRef.current.values()].filter(Boolean).length
    const pct = total ? Math.round((right / total) * 100) : 0
    const missed = [...missedRef.current.values()]
    return (
      <div className="space-y-3" data-testid="study-done">
        <div className="rounded-3xl border border-neutral-200 bg-paper px-5 py-6 text-center">
          <GraduationCap className="mx-auto mb-1 text-forest" size={30} />
          <p className="text-xl font-bold">{queue.length === 0 ? '복습할 단어가 없어요' : pct === 100 ? '모두 맞혔어요!' : '수고했어요!'}</p>
          {queue.length > 0 && (
            <>
              <div className="mx-auto mt-4 flex h-[118px] w-[118px] items-center justify-center rounded-full" style={{ background: `conic-gradient(rgb(var(--c-forest)) 0 ${pct}%, rgb(var(--c-forest-soft)) ${pct}% 100%)` }} data-testid="study-ring">
                <div className="flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full bg-paper">
                  <b className="text-[26px] leading-none text-forest">{pct}%</b>
                  <span className="mt-1 text-[11px] text-neutral-400">
                    {right} / {total} 맞힘
                  </span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-neutral-200 py-2.5">
                  <b className="block text-xl text-forest" data-testid="stat-ups">
                    {isPractice ? total : upsRef.current}
                  </b>
                  <span className="text-[11px] text-neutral-500">{isPractice ? '푼 단어' : '단계 올라감'}</span>
                </div>
                <div className="rounded-2xl border border-neutral-200 py-2.5">
                  <b className="block text-xl text-forest" data-testid="stat-streak">
                    {streak}일
                  </b>
                  <span className="text-[11px] text-neutral-500">연속 복습</span>
                </div>
                <div className="rounded-2xl border border-neutral-200 py-2.5">
                  <b className="flex items-center justify-center gap-0.5 text-xl text-forest" data-testid="stat-combo">
                    <Flame size={17} className="text-amber-600" />
                    {bestCombo}
                  </b>
                  <span className="text-[11px] text-neutral-500">최고 연속 정답</span>
                </div>
              </div>
            </>
          )}
          {isPractice && queue.length > 0 && <p className="mt-3 text-xs text-neutral-400">연습 모드라서 복습 일정은 바뀌지 않았어요.</p>}
        </div>

        {missed.length > 0 && (
          <div className="rounded-3xl border border-neutral-200 bg-paper px-4 py-3" data-testid="missed-box">
            <p className="text-sm font-bold text-red-700">다시 볼 단어 {missed.length}개</p>
            <p className="mb-1 text-xs text-neutral-400">눌러서 자세히 보기</p>
            {missed.map((w) => (
              <button
                key={w.key}
                type="button"
                onClick={() => onExit([...changed.current.values()], w.key)}
                data-testid="missed-row"
                className="flex w-full items-center gap-3 border-t border-neutral-100 py-2.5 text-left active:bg-neutral-50"
              >
                <b className="break-words">{w.word}</b>
                <span className="ml-auto max-w-[55%] truncate text-sm text-neutral-500">{w.ko || w.enDef || ''}</span>
              </button>
            ))}
          </div>
        )}

        {missed.length > 0 && (
          <button type="button" onClick={() => restartWith(missed)} data-testid="redo-missed" className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-forest py-3.5 font-bold text-forest active:bg-forest-soft">
            <RotateCcw size={18} />
            틀린 {missed.length}개만 다시 풀기
          </button>
        )}
        <button type="button" onClick={() => onExit([...changed.current.values()])} data-testid="study-exit" className="w-full rounded-2xl bg-forest py-3.5 font-bold text-white">
          단어장으로
        </button>
      </div>
    )
  }

  // ---------- 복습 중 ----------
  if (!cur || !item) return null
  const progress = Math.round((idx / queue.length) * 100)
  const choiceDone = picked !== null
  const choiceRight = choiceDone && item.opts?.[picked] === cur.ko

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => onExit([...changed.current.values()])} aria-label="복습 그만하기" className="rounded-full p-2 text-neutral-500 active:bg-neutral-200">
          <X size={22} />
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-forest-soft">
          <div className="h-full bg-forest transition-all" style={{ width: `${progress}%` }} />
        </div>
        {combo >= 2 && (
          <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800" data-testid="combo">
            <Flame size={13} />
            {combo}연속
          </span>
        )}
        <span className="text-sm tabular-nums text-neutral-500">
          {idx + 1} / {queue.length}
        </span>
      </div>

      <div className="rounded-3xl border border-neutral-200 bg-paper p-5" data-testid="study-card" data-kind={kind}>
        <span className="rounded-full bg-forest-soft px-2.5 py-0.5 text-xs font-bold text-forest" data-testid="kind-chip">
          {KIND_LABEL[kind]}
        </span>

        {kind === 'meaning' && (
          <>
            <div className="mt-2 flex items-start justify-between gap-2">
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
        )}

        {kind === 'choice' && item.opts && (
          <>
            <div className="mt-2 flex items-start justify-between gap-2">
              <div>
                <p className="break-words text-3xl font-bold" data-testid="choice-word">
                  {cur.word}
                </p>
                {cur.phonetic && <p className="text-neutral-500">{cur.phonetic}</p>}
              </div>
              <button type="button" onClick={() => play(cur)} aria-label="발음 듣기" className="flex-none rounded-full bg-forest-soft p-3 text-forest">
                <Volume2 size={22} />
              </button>
            </div>
            <p className="mt-3 rounded-xl bg-[#fbf8ee] px-3 py-2.5 font-serif text-[15px] leading-relaxed text-neutral-700">
              <Sentence text={cur.sentence} word={cur.tapped} />
            </p>
            {voiceMsg && <p className="mt-2 text-xs text-amber-700">{voiceMsg}</p>}
            <p className="mt-3 text-xs text-neutral-400">알맞은 뜻은?</p>
            <div className="mt-1" data-testid="choice-opts">
              {item.opts.map((o, i) => {
                const isAns = o === cur.ko
                const state = !choiceDone ? '' : isAns ? 'ok' : i === picked ? 'no' : ''
                return (
                  <button
                    key={o}
                    type="button"
                    disabled={choiceDone}
                    onClick={() => setPicked(i)}
                    data-testid="choice-opt"
                    data-state={state || 'idle'}
                    className={`mt-2 flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-3 text-left text-[15px] font-bold ${
                      state === 'ok' ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : state === 'no' ? 'border-red-500 bg-red-50 text-red-700' : 'border-neutral-200 bg-white active:bg-forest-soft'
                    } ${choiceDone && !state ? 'opacity-50' : ''}`}
                  >
                    <span className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs ${state === 'ok' ? 'bg-emerald-600 text-white' : state === 'no' ? 'bg-red-500 text-white' : 'bg-forest-soft text-forest'}`}>
                      {state === 'ok' ? <Check size={14} /> : state === 'no' ? <X size={14} /> : i + 1}
                    </span>
                    <span className="min-w-0 break-words">{o}</span>
                  </button>
                )
              })}
            </div>
            {choiceDone && (
              <div className="mt-3" data-testid="choice-result">
                <div className={`rounded-xl px-4 py-2.5 text-sm ${choiceRight ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
                  <p className="font-bold">{choiceRight ? '정답이에요!' : `정답은 「${cur.ko}」`}</p>
                  {cur.enDef && <p className="mt-1 leading-snug text-neutral-700">{cur.enDef}</p>}
                  {cur.sentenceKo && <p className="mt-1 leading-snug text-neutral-700">{cur.sentenceKo}</p>}
                </div>
                <button type="button" onClick={() => void answer(choiceRight ? 'good' : 'again')} data-testid="choice-next" className="mt-3 w-full rounded-2xl bg-forest py-3.5 font-bold text-white">
                  다음
                </button>
              </div>
            )}
          </>
        )}

        {kind === 'cloze' && (
          <>
            <p className="mt-3 text-xs font-semibold text-neutral-400">빈칸에 들어갈 단어는?</p>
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
          </>
        )}

        {kind === 'listen' && (
          <>
            <div className="mt-3 flex flex-col items-center" data-testid="listen-box">
              <button type="button" onClick={() => play(cur)} aria-label="발음 듣기" data-testid="listen-play" className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-forest text-white active:bg-forest-dark">
                <Volume2 size={32} />
              </button>
              <button type="button" onClick={() => play(cur, true)} data-testid="listen-slow" className="mt-2 flex items-center gap-1.5 rounded-full border border-forest/30 px-3 py-1 text-xs font-semibold text-forest active:bg-forest-soft">
                <Turtle size={14} />
                천천히 듣기
              </button>
              <p className="mt-2 text-xs text-neutral-400">들은 단어를 철자대로 써 보세요</p>
            </div>
            {voiceMsg && <p className="mt-2 text-center text-xs text-amber-700">{voiceMsg}</p>}
            <div className="mt-2 space-y-1 text-[15px] leading-snug" data-testid="hints">
              {showKo && cur.ko && (
                <p className="text-forest">
                  <b>힌트</b> · {cur.ko}
                  {cur.pos && <span className="ml-1.5 rounded-full bg-forest-soft px-1.5 py-0.5 text-xs font-semibold">{cur.pos}</span>}
                </p>
              )}
              {showDef && maskedDef && (
                <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900" data-testid="def-hint">
                  영어 뜻 · {maskedDef}
                </p>
              )}
            </div>
          </>
        )}

        {typing && (
          <>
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
                {kind === 'listen' && (
                  <div className="mt-2 rounded-xl bg-[#fbf8ee] px-3 py-2 text-sm leading-relaxed text-neutral-700" data-testid="listen-detail">
                    {cur.ko && <p className="font-bold text-forest">{cur.ko}</p>}
                    <p className="font-serif">
                      <Sentence text={cur.sentence} word={cur.tapped} />
                    </p>
                  </div>
                )}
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
