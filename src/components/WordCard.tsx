import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bookmark, ExternalLink, Play, Sparkles, Volume2, X } from 'lucide-react'
import { lookupDictionary, lookupEtymology, type DictEntry } from '../lib/dictionary'
import { dictLinks } from '../lib/links'
import { pronounce } from '../lib/speak'
import { getSettings } from '../lib/settings'
import { deleteWord, getWordRecord, putWord } from '../lib/db'
import type { PhrasalMatch } from '../lib/phrasal'
import type { WordLoc, WordRecord } from '../lib/types'
import { ENRICH_VERSION, mergeKo } from '../lib/enrich'
import GlossText from './GlossText'
import InfoTip from './InfoTip'
import AskAiSheet from './AskAiSheet'
import SentenceMapPanel from './SentenceMapPanel'
import Sentence from './Sentence'
import { guessPos } from '../lib/posGuess'
import { translatePhraseKo, translateSentenceKo, translateWordKo, type KoSentence, type KoWord } from '../lib/translate'

interface Props {
  word: string
  sentence: string
  /** 누른 단어를 가리지 않도록 카드를 위 또는 아래에 둔다 */
  place: 'top' | 'bottom'
  bookId: string
  bookTitle: string
  /** 단어를 누른 책 안의 자리 */
  loc?: WordLoc
  /** 누른 단어가 든 문장의 자리(재배열 보기). AI 답을 그 문장 옆에 표시하는 데 쓴다 */
  anchor?: { para: number; start: number; end: number }
  /** 누른 단어가 구동사의 일부로 판별됐으면 그 구동사 */
  phrase?: PhrasalMatch | null
  /** 문장 안에서 누른 단어가 시작하는 글자 위치(쓰인 품사를 짐작하는 데 씀) */
  index?: number
  /** 여러 단어를 끌어서 고른 구절이면 true(사전 대신 문장 속 뜻을 풀이) */
  selection?: boolean
  /** 형광펜 · 메모(재배열 보기에서만. 없으면 원본 보기 안내) */
  /** 카드가 쓸 수 있는 높이(px) */
  maxHeight: number
  /** 설정이 바뀌면 숫자가 바뀐다(번역을 다시 한다) */
  settingsRev: number
  onOpenSettings: () => void
  /** 듣기 · 섀도잉 중이면 「이 문장부터 듣기」 */
  onListenHere?: () => void
  onClose: () => void
}

// 카드 크기 · 위치: 끌어서 옮기고 모서리를 끌어 가로 · 세로를 바꾼다. 크기는 기억하고, 사용자가 옮겨 둔 위치도 기억한다(옮기지 않았으면 누른 단어 위 · 아래 빈 공간에 자동으로)
const FRAME_KEY = 'er-card-frame'
const CARD_MIN = 140 // 최소 높이
const CARD_MIN_W = 300 // 최소 너비(단어 · 버튼이 한 줄에 들어가는 폭)
const EDGE = 6 // 화면 가장자리 여백
interface Frame {
  x: number
  y: number
  w: number
  h: number
}
interface SavedFrame {
  w: number
  h: number
  x?: number
  y?: number
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

function readFrame(): SavedFrame | null {
  try {
    const v = JSON.parse(localStorage.getItem(FRAME_KEY) || 'null') as SavedFrame | null
    return v && v.w >= CARD_MIN_W && v.h >= CARD_MIN ? v : null
  } catch {
    return null
  }
}
function writeFrame(v: SavedFrame | null) {
  try {
    if (v === null) localStorage.removeItem(FRAME_KEY)
    else localStorage.setItem(FRAME_KEY, JSON.stringify({ w: Math.round(v.w), h: Math.round(v.h), ...(v.x !== undefined && v.y !== undefined ? { x: Math.round(v.x), y: Math.round(v.y) } : {}) }))
  } catch {
    /* 무시 */
  }
}

type Ko<T> = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; data: T } | { kind: 'error'; msg: string }

type State = { kind: 'loading' } | { kind: 'ok'; entry: DictEntry } | { kind: 'none' } | { kind: 'error' }

const POS_KO: Record<string, string> = {
  noun: '명사',
  verb: '동사',
  adjective: '형용사',
  adverb: '부사',
  pronoun: '대명사',
  preposition: '전치사',
  conjunction: '접속사',
  interjection: '감탄사',
  determiner: '한정사',
  article: '관사',
  exclamation: '감탄사',
  'phrasal verb': '구동사',
  idiom: '숙어',
}

/** 짐작한 품사 순서에 있으면 앞으로(없으면 원래 순서 유지) */
function rankOf(guess: string[] | null, pos: string): number {
  if (!guess) return 0
  const i = guess.indexOf(pos)
  return i < 0 ? 99 : i
}

export default function WordCard({ word, sentence, place, bookId, bookTitle, loc, anchor, phrase, index, selection, maxHeight, settingsRev, onOpenSettings, onListenHere, onClose }: Props) {
  const [asking, setAsking] = useState(false) // 「AI에게 묻기」 창
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [ety, setEty] = useState<string | null | undefined>(undefined) // undefined = 불러오는 중
  const [ko, setKo] = useState<Ko<KoWord>>({ kind: 'loading' })
  const [sent, setSent] = useState<Ko<KoSentence>>({ kind: 'idle' })
  const [voiceMsg, setVoiceMsg] = useState('')
  // 구동사로 알아봤어도 「단어만 따로 보기」를 고르면 한 단어로 본다
  const [asWord, setAsWord] = useState(false)
  const ph = asWord ? null : phrase ?? null
  const phKey = ph ? `${ph.entry.lemma}|${ph.display}` : ''
  // 카드 틀: null이면 자동(누른 단어 위 · 아래의 빈 공간, 가로는 화면 폭), 값이 있으면 사용자가 정한 위치 · 크기
  const [frame, setFrame] = useState<Frame | null>(null)
  const cardRef = useRef<HTMLElement>(null)
  const pinned = useRef(false) // 사용자가 위치를 옮겨 둠(다음 카드도 그 자리에 뜬다)
  const opRef = useRef<{ kind: string; px: number; py: number; f: Frame; moved: boolean } | null>(null)

  useEffect(() => {
    setAsWord(false)
  }, [word, sentence])

  useEffect(() => {
    // 구동사: 내장 사전의 뜻을 바로 쓴다(네트워크 없이)
    if (ph) {
      setState({ kind: 'ok', entry: { word: ph.entry.lemma, meanings: [{ pos: ph.entry.kind === 'idiom' ? 'idiom' : 'phrasal verb', defs: [{ def: ph.entry.en }] }] } })
      setEty(null)
      return
    }
    // 끌어서 고른 구절: 사전에 없으니 문장 속 뜻만 풀이한다(아래 한국어 뜻 칸)
    if (selection) {
      setState({ kind: 'ok', entry: { word, meanings: [] } })
      setEty(null)
      return
    }
    const ac = new AbortController()
    setState({ kind: 'loading' })
    setEty(undefined)
    lookupDictionary(word, ac.signal)
      .then((entry) => {
        if (ac.signal.aborted) return
        if (!entry) {
          setState({ kind: 'none' })
          setEty(null)
          return
        }
        setState({ kind: 'ok', entry })
        lookupEtymology(entry.word)
          .then((t) => !ac.signal.aborted && setEty(t))
          .catch(() => !ac.signal.aborted && setEty(null))
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setState({ kind: 'error' })
        setEty(null)
      })
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, phKey])

  // 한국어 뜻(문장 속 문맥). 설정이 바뀌면 다시.
  useEffect(() => {
    if (ph) {
      setKo({ kind: 'ok', data: { meaning: ph.entry.ko[0], other: ph.entry.ko.slice(1), pos: ph.entry.kind === 'idiom' ? '숙어' : '구동사', source: 'builtin' } })
      return
    }
    const ac = new AbortController()
    setKo({ kind: 'loading' })
    ;(selection
      ? translatePhraseKo(word, sentence, ac.signal)
      : translateWordKo(word, sentence, ac.signal, index, (early) => !ac.signal.aborted && setKo({ kind: 'ok', data: early })))
      .then((data) => !ac.signal.aborted && setKo({ kind: 'ok', data }))
      .catch((e: Error) => !ac.signal.aborted && setKo({ kind: 'error', msg: e.message || '번역하지 못했어요.' }))
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, sentence, settingsRev, phKey])

  useEffect(() => {
    setSent({ kind: 'idle' })
    setVoiceMsg('')
  }, [word, sentence, settingsRev])

  const sentResult = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (sent.kind === 'ok') sentResult.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [sent.kind])

  const showSentence = () => {
    if (sent.kind === 'ok') {
      setSent({ kind: 'idle' })
      return
    }
    setSent({ kind: 'loading' })
    // 무엇이 느려져도 「해석 중…」에서 영영 멈추지 않도록 전체 시간 제한을 둔다
    const ac = new AbortController()
    const timer = window.setTimeout(() => ac.abort(), 30_000)
    translateSentenceKo(sentence, ac.signal)
      .then((data) => setSent({ kind: 'ok', data }))
      .catch((e: Error) =>
        setSent({ kind: 'error', msg: e.name === 'AbortError' ? '해석이 너무 오래 걸려서 멈췄어요. 인터넷 연결을 확인하고 「다시 시도」를 눌러 주세요.' : `${e.message || '해석하지 못했어요.'} 「다시 시도」를 눌러 보세요.` }),
      )
      .finally(() => window.clearTimeout(timer))
  }

  const play = (text: string, audio?: string) => {
    setVoiceMsg('')
    void pronounce(text, audio).then((r) => {
      // 잘 읽히는 중(기기 음성 포함)에는 아무 안내도 띄우지 않고, 소리를 못 낼 때만 알린다
      if (r.how === 'none') setVoiceMsg(`소리를 내지 못했어요: ${r.reason}. 설정의 「소리 테스트」로 확인해 보세요.`)
    })
  }

  const rootEl = () => cardRef.current?.offsetParent as HTMLElement | null
  const maxAllowed = () => Math.max(220, (rootEl()?.clientHeight ?? window.innerHeight) - 150)
  /** 지금 카드의 자리(자동 배치 포함)를 부모 기준 좌표로 잰다 */
  const measure = (): Frame => {
    const root = rootEl()
    const el = cardRef.current
    if (!root || !el) return { x: EDGE, y: EDGE, w: CARD_MIN_W, h: CARD_MIN }
    const rr = root.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { x: r.left - rr.left, y: r.top - rr.top, w: r.width, h: r.height }
  }
  /** 자동 배치에서 높이 h일 때의 세로 위치(위쪽 카드는 위에서, 아래쪽 카드는 아래에서 붙는다) */
  const autoY = (h: number): number => {
    const root = rootEl()
    const el = cardRef.current
    if (!root || !el) return EDGE
    const rr = root.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return place === 'top' ? r.top - rr.top : root.clientHeight - (rr.bottom - r.bottom) - h
  }

  // 저장해 둔 크기(· 위치)가 있으면 처음부터 그대로 뜬다(그려지기 전에 정해서 번쩍이지 않게)
  useLayoutEffect(() => {
    const saved = readFrame()
    const root = rootEl()
    if (!saved || !root) return
    const W = root.clientWidth
    const H = root.clientHeight
    const w = clamp(saved.w, CARD_MIN_W, W - EDGE * 2)
    if (saved.x !== undefined && saved.y !== undefined) {
      const h = clamp(saved.h, CARD_MIN, H - EDGE * 2)
      pinned.current = true
      setFrame({ w, h, x: clamp(saved.x, EDGE, W - w - EDGE), y: clamp(saved.y, EDGE, H - h - EDGE) })
    } else {
      const h = clamp(saved.h, CARD_MIN, Math.max(CARD_MIN, maxHeight))
      setFrame({ w, h, x: (W - w) / 2, y: autoY(h) })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 화면 크기(회전)가 바뀌면 카드가 화면 밖으로 나가지 않게
  useEffect(() => {
    const fit = () => {
      const root = rootEl()
      if (!root) return
      setFrame((f) => {
        if (!f) return f
        const W = root.clientWidth
        const H = root.clientHeight
        const w = Math.min(f.w, W - EDGE * 2)
        const h = Math.min(f.h, H - EDGE * 2)
        return { w, h, x: clamp(f.x, EDGE, W - w - EDGE), y: clamp(f.y, EDGE, H - h - EDGE) }
      })
    }
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // 끌기: kind = move(이동) · tl/tr/bl/br(모서리로 크기 조절)
  const begin = (kind: string) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    opRef.current = { kind, px: e.clientX, py: e.clientY, f: frame ?? measure(), moved: false }
  }
  const drag = (e: React.PointerEvent) => {
    const o = opRef.current
    const root = rootEl()
    if (!o || !root) return
    const dx = e.clientX - o.px
    const dy = e.clientY - o.py
    if (!o.moved && Math.hypot(dx, dy) < 6) return
    o.moved = true
    const W = root.clientWidth
    const H = root.clientHeight
    let { x, y, w, h } = o.f
    if (o.kind === 'move') {
      x = clamp(x + dx, EDGE, W - w - EDGE)
      y = clamp(y + dy, EDGE, H - h - EDGE)
    } else {
      if (o.kind.includes('r')) w = clamp(o.f.w + dx, CARD_MIN_W, W - EDGE - x)
      if (o.kind.includes('l')) {
        w = clamp(o.f.w - dx, CARD_MIN_W, o.f.x + o.f.w - EDGE)
        x = o.f.x + o.f.w - w
      }
      if (o.kind.includes('b')) h = clamp(o.f.h + dy, CARD_MIN, H - EDGE - y)
      if (o.kind.includes('t')) {
        h = clamp(o.f.h - dy, CARD_MIN, o.f.y + o.f.h - EDGE)
        y = o.f.y + o.f.h - h
      }
    }
    setFrame({ x, y, w, h })
  }
  const end = () => {
    const o = opRef.current
    opRef.current = null
    if (!o) return
    if (o.moved) {
      if (o.kind === 'move') pinned.current = true
      const f = cardRef.current ? measure() : o.f
      writeFrame(pinned.current ? f : { w: f.w, h: f.h })
    } else if (o.kind === 'move') {
      if (frame) {
        // 누르면 자동 배치(원래 모습)로
        setFrame(null)
        pinned.current = false
        writeFrame(null)
      } else {
        // 누르면 크게 펼치기(저장하지는 않음)
        const root = rootEl()
        const h = maxAllowed()
        if (root) setFrame({ x: EDGE, y: clamp(autoY(h), EDGE, root.clientHeight - h - EDGE), w: root.clientWidth - EDGE * 2, h })
      }
    }
  }
  const grabHandlers = (kind: string) => ({ onPointerDown: begin(kind), onPointerMove: drag, onPointerUp: end, onPointerCancel: () => (opRef.current = null) })

  const grabber = (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="카드 이동. 끌어서 옮기고, 모서리를 끌어 가로 · 세로 크기를 바꿔요. 누르면 크게 또는 원래대로"
      data-testid="grabber"
      className="flex flex-none cursor-move touch-none items-center justify-center py-3"
      {...grabHandlers('move')}
    >
      <div className="h-1.5 w-14 rounded-full bg-neutral-300" />
    </div>
  )
  // 네 모서리 크기 조절 손잡이(눈에 보이는 표시는 손잡이 막대의 반대쪽 두 모서리에만)
  const corner = (kind: 'tl' | 'tr' | 'bl' | 'br') => {
    const far = place === 'bottom' ? kind[0] === 'b' : kind[0] === 't'
    const pos = { tl: 'left-0 top-0', tr: 'right-0 top-0', bl: 'bottom-0 left-0', br: 'bottom-0 right-0' }[kind]
    const cur = kind === 'tl' || kind === 'br' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
    const rot = { tl: 'rotate-180', tr: '-rotate-90', bl: 'rotate-90', br: '' }[kind]
    return (
      <div key={kind} data-testid={`resize-${kind}`} aria-hidden className={`absolute z-30 h-7 w-7 touch-none ${pos} ${cur}`} {...grabHandlers(kind)}>
        {far && (
          <svg viewBox="0 0 16 16" className={`absolute bottom-1 right-1 h-3.5 w-3.5 text-neutral-300 ${rot}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M14 4 4 14M14 9 9 14" />
          </svg>
        )}
      </div>
    )
  }

  const hasKey = !!getSettings().geminiKey
  const entry = state.kind === 'ok' ? state.entry : null
  // 문장에서 쓰인 품사를 짐작해(예: to 뒤 = 동사) 그 품사의 풀이를 맨 위로 올린다
  const guess = ph || selection || index === undefined ? null : guessPos(sentence, index)
  const meanings = entry ? [...entry.meanings].sort((a, b) => rankOf(guess, a.pos) - rankOf(guess, b.pos)) : []
  const shown = ph ? ph.entry.lemma : entry?.word ?? word.toLowerCase()
  const key = shown.toLowerCase()

  // 단어장: 저장 여부 · 자동 저장
  const [saved, setSaved] = useState<WordRecord | null>(null)
  const etyText = typeof ety === 'string' ? ety : undefined
  const koData = ko.kind === 'ok' ? ko.data : null
  const sentKo = sent.kind === 'ok' ? sent.data.ko : undefined

  const buildRecord = (): WordRecord => {
    const now = Date.now()
    let r: WordRecord = {
      key,
      word: shown,
      phonetic: entry?.phonetic,
      audio: entry?.audio,
      enDef: entry?.meanings[0]?.defs[0]?.def,
      meanings: entry?.meanings,
      etymology: etyText,
      sentenceKo: sentKo,
      sentence,
      tapped: ph ? ph.display : word,
      phraseWords: ph ? ph.parts.map((p) => p.text) : selection ? word.split(/\s+/).filter(Boolean) : undefined,
      bookId,
      bookTitle,
      savedAt: now,
      loc,
      box: 0,
      due: now,
      reps: 0,
      lapses: 0,
    }
    if (koData) r = mergeKo(r, koData)
    return r
  }

  useEffect(() => {
    setSaved(null)
  }, [word, sentence])

  // 이미 단어장에 있는 단어인지 확인(저장은 북마크 버튼을 눌렀을 때만)
  useEffect(() => {
    let alive = true
    void getWordRecord(key).then((rec) => {
      if (alive && rec) setSaved(rec)
    })
    return () => {
      alive = false
    }
  }, [key])

  // 저장된 뒤에 도착하는 내용(한국어 뜻 · 영어 뜻 · 어원 · 문장 해석)을 단어장에 채워 넣는다
  useEffect(() => {
    if (!saved) return
    let next = saved
    if (koData) next = mergeKo(next, koData)
    if (entry && !next.meanings) {
      next = { ...next, meanings: entry.meanings, phonetic: next.phonetic ?? entry.phonetic, audio: next.audio ?? entry.audio, enDef: next.enDef ?? entry.meanings[0]?.defs[0]?.def }
    }
    if (etyText && next.etymology !== etyText) next = { ...next, etymology: etyText }
    if (sentKo && next.sentenceKo !== sentKo) next = { ...next, sentenceKo: sentKo }
    if (entry && koData && ety !== undefined && next.enriched !== ENRICH_VERSION) next = { ...next, enriched: ENRICH_VERSION }
    if (JSON.stringify(next) !== JSON.stringify(saved)) {
      setSaved(next)
      void putWord(next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved?.key, koData, entry, etyText, ety, sentKo])

  const toggleSave = async () => {
    if (saved) {
      setSaved(null)
      await deleteWord(key)
    } else {
      const r = buildRecord()
      setSaved(r)
      await putWord(r)
    }
  }

  return (
    <section
      ref={cardRef}
      role="dialog"
      aria-label={`${word} 뜻`}
      data-testid="wordcard"
      className="absolute inset-x-2 z-20 flex flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-paper shadow-2xl"
      style={
        frame
          ? { left: frame.x, top: frame.y, width: frame.w, height: frame.h, right: 'auto', bottom: 'auto', maxHeight: 'none' }
          : {
              maxHeight,
              maxWidth: 680,
              marginInline: 'auto',
              ...(place === 'top' ? { top: 'calc(52px + var(--safe-top) + 8px)' } : { bottom: 'calc(48px + var(--safe-bottom) + 8px)' }),
            }
      }
    >
      {(['tl', 'tr', 'bl', 'br'] as const).map(corner)}
      {place === 'bottom' && grabber}
      <div className={`min-h-0 flex-1 overflow-y-auto px-4 pb-4 ${place === 'bottom' ? 'pt-0' : 'pt-4'}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-2xl font-bold leading-tight">{shown}</h2>
          {!ph && entry && entry.word.toLowerCase() !== word.toLowerCase() && (
            <p className="text-xs text-neutral-400">「{word}」의 원형으로 찾았어요</p>
          )}
          {entry?.phonetic && <p className="mt-0.5 text-neutral-500">{entry.phonetic}</p>}
          {saved && <p className="mt-0.5 text-xs font-semibold text-forest">단어장에 저장됨</p>}
        </div>
        <button
          type="button"
          onClick={() => void toggleSave()}
          aria-label={saved ? '단어장에서 빼기' : '단어장에 저장'}
          aria-pressed={!!saved}
          data-testid="bookmark"
          className={`flex-none rounded-full p-2.5 ${saved ? 'bg-forest text-white' : 'bg-forest-soft text-forest active:bg-forest/20'}`}
        >
          <Bookmark size={22} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          onClick={() => play(shown, entry?.audio)}
          aria-label="발음 듣기"
          className="flex-none rounded-full bg-forest-soft p-2.5 text-forest active:bg-forest/20"
        >
          <Volume2 size={22} />
        </button>
        <button type="button" onClick={onClose} aria-label="닫기" className="flex-none rounded-full p-2.5 text-neutral-400 active:bg-neutral-100">
          <X size={22} />
        </button>
      </div>

      {onListenHere && (
        <button type="button" onClick={onListenHere} data-testid="listen-here" className="mt-2 inline-flex items-center gap-1 rounded-full border border-forest/30 px-3 py-1.5 text-[13px] font-semibold text-forest active:bg-forest-soft">
          <Play size={14} fill="currentColor" />이 문장부터 듣기
        </button>
      )}

      {ph && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="phrase-info">
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{ph.entry.kind === 'idiom' ? '숙어' : '구동사'}</span>
          <span className="text-neutral-600">
            문장 속 표현 <b className="font-serif text-ink">{ph.display}</b>
          </span>
          <button type="button" onClick={() => setAsWord(true)} data-testid="as-word" className="font-semibold text-forest underline">
            「{word}」만 따로 보기
          </button>
        </div>
      )}
      {selection && !ph && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="selection-info">
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{ko.kind === 'ok' && ko.data.pos ? ko.data.pos : '구절'}</span>
          <span className="text-neutral-600">고른 말 전체를 이 문장 속 뜻으로 풀이해요</span>
        </div>
      )}
      {!ph && phrase && (
        <div className="mt-2 text-sm" data-testid="phrase-back">
          <button type="button" onClick={() => setAsWord(false)} className="font-semibold text-forest underline">
            {phrase.entry.kind === 'idiom' ? '숙어' : '구동사'} 「{phrase.entry.lemma}」로 보기
          </button>
        </div>
      )}

      {voiceMsg && <p className="mt-2 text-xs leading-relaxed text-amber-700" role="status">{voiceMsg}</p>}

      <div className="mt-2.5 rounded-xl bg-forest-soft px-3 py-2.5" data-testid="ko-word">
        {ko.kind === 'loading' && <p className="text-sm text-neutral-500">한국어 뜻 찾는 중…</p>}
        {ko.kind === 'error' && <p className="text-sm text-red-700">{ko.msg}</p>}
        {ko.kind === 'ok' && ko.data.aiPending && (
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-forest/80" data-testid="ai-pending">
            <Sparkles size={12} className="animate-pulse" />
            AI 뜻 불러오는 중… 아래는 사전 뜻
          </p>
        )}
        {ko.kind === 'ok' && ko.data.source === 'gemini' && (
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-forest/80" data-testid="ai-done">
            <Sparkles size={12} />
            AI 뜻(이 문장 속 뜻)
          </p>
        )}
        {ko.kind === 'ok' && (
          <>
            <div className="flex items-start justify-between gap-1">
              <p className="text-[17px] font-bold leading-snug text-forest">
                {ko.data.pos && <span className="mr-1.5 text-sm font-semibold text-forest/70">{ko.data.pos}</span>}
                {ko.data.meaning}
              </p>
              {(ko.data.note || ko.data.source !== 'gemini') && (
                <InfoTip warn={!!ko.data.note} label="뜻에 대한 설명 보기">
                  {ko.data.note && <span className="block text-amber-300">{ko.data.note}</span>}
                  {ko.data.source !== 'gemini' && (
                    <span className={`block ${ko.data.note ? 'mt-1.5' : ''}`}>
                      {ko.data.source === 'wiktionary'
                        ? 'Wiktionary 번역표예요(번역표에 없는 품사는 영어 풀이를 자동번역해 채웠어요). 이 문장에 맞을 것 같은 뜻부터 보여 주고 다른 뜻도 이어서 보여 줘요.'
                        : ko.data.source === 'builtin'
                          ? '내장 구동사 · 숙어 사전 기준이에요. 뜻이 여러 개면 이 문장에 맞는 것을 골라 보세요.'
                          : '무료 자동번역이라 틀릴 수 있어요.'}
                    </span>
                  )}
                  {!hasKey && ko.data.source !== 'builtin' && ko.data.source !== 'gemini' && (
                    <button type="button" onClick={onOpenSettings} className="mt-1.5 block text-left font-semibold text-sky-300 underline">
                      AI 키를 넣으면 문맥에 맞게 정확해져요
                    </button>
                  )}
                </InfoTip>
              )}
            </div>
            {ko.data.senses?.[0]?.gloss && <p className="text-xs text-neutral-500">{ko.data.senses[0].gloss}</p>}
            {ko.data.senses && ko.data.senses.length > 1 ? (
              <ul className="mt-2 space-y-1.5 border-t border-forest/15 pt-2" data-testid="ko-senses">
                {ko.data.senses.slice(1, 6).map((sn, i) => (
                  <li key={i} className="text-[14px] leading-snug">
                    {sn.pos && <span className="mr-1 rounded bg-white/70 px-1 text-[11px] font-bold text-forest/80">{POS_KO[sn.pos] ?? sn.pos}</span>}
                    {sn.gloss && <span className="text-neutral-500">{sn.gloss.length > 70 ? `${sn.gloss.slice(0, 70)}…` : sn.gloss} → </span>}
                    <b className="text-forest">{sn.ko.join(', ')}</b>
                    {sn.machine && <span className="ml-1 text-[11px] text-neutral-400">(자동번역)</span>}
                  </li>
                ))}
              </ul>
            ) : (
              !ko.data.senses && ko.data.other.length > 0 && <p className="mt-0.5 text-sm text-neutral-600">다른 뜻: {ko.data.other.join(' · ')}</p>
            )}
            {ko.data.note && ko.data.source !== 'gemini' && hasKey && (
              <p className="mt-2 border-t border-forest/15 pt-1.5 text-xs leading-snug text-amber-700" data-testid="ai-fail">
                {ko.data.note}
              </p>
            )}
          </>
        )}
      </div>

      {sentence && (
        <div className="mt-2.5 rounded-xl bg-paper px-3 py-2">
          <p className="font-serif text-[15px] leading-relaxed text-neutral-700" data-testid="sentence-text">
            <Sentence text={sentence} word={ph ? ph.display : word} />
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <button
              type="button"
              onClick={showSentence}
              disabled={sent.kind === 'loading'}
              className="rounded-full border border-forest/30 bg-paper px-3 py-1 text-[13px] font-semibold text-forest active:bg-forest-soft disabled:opacity-50"
            >
              {sent.kind === 'ok' ? '해석 접기' : sent.kind === 'loading' ? '해석 중…' : sent.kind === 'error' ? '다시 시도' : '문장 해석 보기'}
            </button>
            <button
              type="button"
              onClick={() => play(sentence)}
              aria-label="문장 듣기"
              className="rounded-full border border-forest/30 bg-paper p-1.5 text-forest active:bg-forest-soft"
            >
              <Volume2 size={16} />
            </button>
            <button
              type="button"
              onClick={() => setAsking(true)}
              data-testid="ask-ai"
              className="ml-auto flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-[13px] font-semibold text-white active:bg-forest-dark"
            >
              <Sparkles size={14} /> AI에게 묻기
            </button>
          </div>
          {sent.kind === 'ok' && (
            <div className="mt-2" data-testid="ko-sentence" ref={sentResult}>
              <div className="flex items-start justify-between gap-1">
                <p className="text-[15px] leading-relaxed text-ink">{sent.data.ko}</p>
                {(sent.data.note || sent.data.source === 'mymemory') && (
                  <InfoTip warn={!!sent.data.note} up label="해석에 대한 설명 보기">
                    {sent.data.note && <span className="block text-amber-300">{sent.data.note}</span>}
                    {sent.data.source === 'mymemory' && <span className={`block ${sent.data.note ? 'mt-1.5' : ''}`}>무료 자동번역이라 어색할 수 있어요.</span>}
                  </InfoTip>
                )}
              </div>
            </div>
          )}
          {sent.kind === 'error' && <p className="mt-2 text-sm text-red-700">{sent.msg}</p>}
          <SentenceMapPanel sentence={sentence} phrase={ph ? ph.display : word} bookTitle={bookTitle} onOpenSettings={onOpenSettings} />
        </div>
      )}

      <div className="mt-2.5 flex gap-1.5">
        {dictLinks(shown).map((l) => (
          <a
            key={l.label}
            href={l.url}
            target="_blank"
            rel="noreferrer"
            title={l.sub}
            className="flex min-w-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-forest/30 px-2.5 py-1.5 text-[13px] font-semibold text-forest active:bg-forest-soft"
          >
            {l.label}
            <ExternalLink size={11} className="flex-none text-neutral-400" />
          </a>
        ))}
      </div>

      {state.kind === 'loading' && <p className="mt-4 text-sm text-neutral-400">뜻 찾는 중…</p>}
      {/* 한국어 뜻과 영어 풀이는 다른 사전에서 따로 찾는다. 한국어 뜻이 나왔으면 「못 찾았다」가 아니라 영어 풀이만 없다고 알린다 */}
      {state.kind === 'none' && ko.kind !== 'loading' && (
        <p className="mt-4 text-sm leading-relaxed text-neutral-500" data-testid="dict-none">
          {ko.kind === 'ok'
            ? '영어 풀이는 무료 사전에 없어서 한국어 뜻만 보여 드려요. 더 자세한 뜻은 위의 사전 링크에서 볼 수 있어요.'
            : '무료 사전에서 이 단어를 찾지 못했어요. 이름이나 특이한 표현일 수 있어요. 위의 사전 링크로 찾아보세요.'}
        </p>
      )}
      {state.kind === 'error' && (
        <p className="mt-4 text-sm leading-relaxed text-neutral-500">
          {ko.kind === 'ok' ? '영어 풀이를' : '뜻을'} 불러오지 못했어요. 인터넷 연결을 확인하고 단어를 다시 눌러 보세요. 위의 사전 링크는 그대로 쓸 수 있어요.
        </p>
      )}

      {entry && (
        <div className="mt-4 space-y-4">
          {meanings.map((m) => (
            <div key={m.pos}>
              <p className="text-sm font-bold text-forest">
                {POS_KO[m.pos] ? `${POS_KO[m.pos]} · ${m.pos}` : m.pos}
              </p>
              <ol className="mt-1 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed">
                {m.defs.map((d, i) => (
                  <li key={i}>
                    <GlossText text={d.def} bookId={bookId} bookTitle={bookTitle} />
                    {d.example && <GlossText text={`“${d.example}”`} className="mt-0.5 font-serif italic text-neutral-500" bookId={bookId} bookTitle={bookTitle} />}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {!ph && (
            <div>
              <p className="text-sm font-bold text-forest">어원 <span className="font-normal text-neutral-400">· 영문(Wiktionary)</span></p>
              {ety === undefined ? (
                <p className="mt-1 text-sm text-neutral-400">불러오는 중…</p>
              ) : ety ? (
                <p className="mt-1 text-[15px] leading-relaxed text-neutral-700">{ety}</p>
              ) : (
                <p className="mt-1 text-sm text-neutral-400">어원 정보를 찾지 못했어요.</p>
              )}
            </div>
          )}
          <p className="text-xs leading-relaxed text-neutral-400">
            {ph
              ? '구동사 · 숙어 뜻은 앱에 내장된 사전이에요. 더 많은 예문은 위의 Longman · 네이버 링크에서 볼 수 있어요.'
              : '영어 뜻은 Free Dictionary API, 어원은 Wiktionary(CC BY-SA)에서 가져옵니다. 한국어 뜻은 위의 번역(또는 네이버), 예문은 Longman, 실제 발음 영상은 YouGlish, 자세한 어원은 Etymonline에서 볼 수 있어요.'}
          </p>
        </div>
      )}
      </div>
      {place === 'top' && grabber}
      {asking && <AskAiSheet phrase={ph ? ph.display : word} sentence={sentence} bookTitle={bookTitle} bookId={bookId} anchor={anchor} page={loc?.mode === 'orig' ? loc.page : undefined} onClose={() => setAsking(false)} />}
    </section>
  )
}
