import { askConfirm } from '../lib/confirm'
import Dialog from './Dialog'
import GlossText from './GlossText'
import { useCallback, useEffect, useState } from 'react'
import { Bookmark, Check, ChevronLeft, GraduationCap, RefreshCw, Search, Volume2 } from 'lucide-react'
import { deleteWord, listWords, putWord } from '../lib/db'
import { ENRICH_VERSION, enrichRecord } from '../lib/enrich'
import { dictLinks } from '../lib/links'
import { getSettings } from '../lib/settings'
import { pronounce } from '../lib/speak'
import { boxOf, isDue, isMastered, isNew, nextDueText } from '../lib/srs'
import { studyStreak } from '../lib/streak'
import { translateSentenceKo } from '../lib/translate'
import type { WordLoc, WordRecord } from '../lib/types'
import Sentence from './Sentence'
import SentenceMapPanel from './SentenceMapPanel'
import Study, { type StudyMode } from './Study'

export const POS_KO: Record<string, string> = {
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

function fmt(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

const SRC_LABEL = { gemini: 'AI(문맥)', wiktionary: 'Wiktionary 번역표', mymemory: '무료 자동번역(틀릴 수 있음)', builtin: '내장 구동사 · 숙어 사전' } as const

export default function Vocab({ onChange, onOpenBook }: { onChange: (n: number) => void; onOpenBook: (bookId: string, at?: WordLoc) => void }) {
  const [words, setWords] = useState<WordRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [detailKey, setDetailKey] = useState<string | null>(null) // 자세히 보는 화면에 띄운 단어
  const [note, setNote] = useState('')
  const [fill, setFill] = useState<{ done: number; total: number } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [starting, setStarting] = useState(false) // 복습 방식 고르는 창
  const [studying, setStudying] = useState<{ mode: StudyMode; practice: boolean; list?: WordRecord[] } | null>(null)
  // 복습 범위: 오늘 복습(일정대로) · 전체 · 직접 고른 단어
  const [scope, setScope] = useState<'due' | 'all' | 'pick'>('all')
  const [selecting, setSelecting] = useState(false) // 목록에서 단어를 고르는 중
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const pickedCount = (words ?? []).filter((w) => picked.has(w.key)).length // 지운 단어는 세지 않는다

  const reload = useCallback(() => {
    void listWords().then((w) => {
      setWords(w)
      onChange(w.length)
    })
  }, [onChange])
  useEffect(reload, [reload])
  useEffect(() => {
    window.addEventListener('er-sync-done', reload)
    window.addEventListener('er-words-changed', reload) // 자세히 보기에서 단어를 담거나 뺀 뒤
    return () => {
      window.removeEventListener('er-sync-done', reload)
      window.removeEventListener('er-words-changed', reload)
    }
  }, [reload])

  const remove = async (w: WordRecord): Promise<void> => {
    if (!(await askConfirm(`「${w.word}」을(를) 단어장에서 뺄까요?`, '빼기'))) throw new Error('cancelled')
    await deleteWord(w.key)
    reload()
  }

  const play = (w: WordRecord) => {
    setNote('')
    void pronounce(w.word, w.audio).then((r) => {
      if (r.how === 'none') setNote(`소리를 내지 못했어요: ${r.reason}. 설정의 「소리 테스트」로 확인해 보세요.`)
    })
  }

  const dueCount = (words ?? []).filter((w) => isDue(w, Date.now())).length
  const masteredCount = (words ?? []).filter(isMastered).length
  // 복습 시작 창의 단계 막대: 새로/틀림(0칸) · 익히는 중(1~2칸) · 거의 외움(3칸) · 외움(4~5칸)
  const levelParts = [
    { t: '새로/틀림', c: '#d9a29a', n: (words ?? []).filter((w) => boxOf(w) === 0).length },
    { t: '익히는 중', c: '#e6c77f', n: (words ?? []).filter((w) => boxOf(w) === 1 || boxOf(w) === 2).length },
    { t: '거의 외움', c: '#a9c7a4', n: (words ?? []).filter((w) => boxOf(w) === 3).length },
    { t: '외움', c: 'rgb(var(--c-forest))', n: masteredCount },
  ]
  const autoWords = (words ?? []).filter((w) => w.auto)

  // 예전 버전의 자동 저장으로 쌓인 단어 정리
  const removeAuto = async () => {
    if (!(await askConfirm(`자동 저장으로 들어온 단어 ${autoWords.length}개를 단어장에서 지울까요?\n직접 북마크한 단어는 그대로 남아요.`))) return
    for (const w of autoWords) await deleteWord(w.key)
    reload()
  }
  const keepAuto = async () => {
    for (const w of autoWords) await putWord({ ...w, auto: undefined })
    reload()
  }

  // 내용이 비어 있는 단어(예전 방식으로 저장된 것 포함) 채우기
  const todo = (words ?? []).filter((w) => w.enriched !== ENRICH_VERSION)
  const fillAll = async () => {
    setNote('')
    const list = [...todo]
    setFill({ done: 0, total: list.length })
    for (let i = 0; i < list.length; i++) {
      try {
        await putWord(await enrichRecord(list[i]))
      } catch {
        /* 한 단어가 실패해도 계속 */
      }
      setFill({ done: i + 1, total: list.length })
    }
    setFill(null)
    reload()
  }

  const refill = async (w: WordRecord) => {
    setBusyKey(w.key)
    try {
      await putWord(await enrichRecord(w))
    } finally {
      setBusyKey(null)
      reload()
    }
  }

  const showSentKo = async (w: WordRecord) => {
    setBusyKey(w.key)
    try {
      const r = await translateSentenceKo(w.sentence)
      await putWord({ ...w, sentenceKo: r.ko })
    } catch (e) {
      setNote((e as Error).message || '해석하지 못했어요.')
    } finally {
      setBusyKey(null)
      reload()
    }
  }

  const detail = detailKey ? (words ?? []).find((w) => w.key === detailKey) ?? null : null
  const term = q.trim().toLowerCase()
  const shown = (words ?? []).filter(
    (w) => !term || w.word.toLowerCase().includes(term) || (w.ko ?? '').includes(term) || w.sentence.toLowerCase().includes(term),
  )

  if (studying && words) {
    return (
      <Study
        words={words}
        mode={studying.mode}
        practice={studying.practice}
        list={studying.list}
        onExit={(changed, openKey) => {
          // 복습 결과를 바로 반영(숫자가 이전 값으로 잠깐 보이지 않게)한 뒤 저장소에서 다시 읽는다
          const byKey = new Map(changed.map((w) => [w.key, w]))
          setWords(words.map((w) => byKey.get(w.key) ?? w))
          setStudying(null) // 고른 단어 · 선택 모드는 그대로 둔다(같은 단어로 다시 학습하거나 고른 것을 고칠 수 있게)
          if (openKey) setDetailKey(openKey)
          reload()
        }}
      />
    )
  }

  return (
    <div className={selecting ? 'pb-20' : undefined}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-neutral-400">저장한 단어</p>
          <h1 className="page-title">단어장</h1>
        </div>
        {words && words.length > 0 && !selecting && (
          <button
            type="button"
            onClick={() => {
              setScope(dueCount > 0 ? 'due' : 'all')
              setStarting(true)
            }}
            data-testid="study-open"
            className="flex flex-none items-center gap-1.5 rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark"
          >
            <GraduationCap size={20} />
            학습하기
          </button>
        )}
      </header>
      {words && words.length > 0 && (
        <div className="-mt-2 mb-4 flex items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-neutral-500" data-testid="vocab-stats">
            저장한 단어 <b>{words.length}</b>개 · 복습할 단어 <b className="text-forest">{dueCount}</b>개
            {masteredCount > 0 && <> · 외운 단어 {masteredCount}개</>}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelecting((v) => !v) // 고른 단어는 남겨 둔다(다시 켜도 그대로)
            }}
            aria-pressed={selecting}
            data-testid="select-toggle"
            className={`flex-none rounded-full border px-3.5 py-1.5 text-sm font-semibold ${selecting ? 'border-transparent bg-forest-soft font-extrabold text-forest' : 'border-forest/40 text-forest active:bg-forest-soft'}`}
          >
            {selecting ? '선택 끝내기' : '선택'}
          </button>
        </div>
      )}
      {words && !selecting && pickedCount > 0 && (
        <div className="-mt-1 mb-4 flex items-center gap-2 rounded-2xl bg-forest-soft px-3 py-2" data-testid="picked-bar">
          <span className="min-w-0 flex-1 text-sm font-semibold text-forest" data-testid="picked-count">
            선택한 단어 {pickedCount}개
          </span>
          <button
            type="button"
            onClick={() => {
              setScope('pick')
              setStarting(true)
            }}
            data-testid="picked-start"
            className="flex flex-none items-center gap-1.5 rounded-full bg-forest px-3.5 py-1.5 text-sm font-bold text-white active:bg-forest-dark"
          >
            <GraduationCap size={16} />
            선택 단어 학습
          </button>
          <button type="button" onClick={() => setPicked(new Set())} data-testid="picked-clear" className="flex-none rounded-full border border-neutral-300 bg-paper px-3 py-1.5 text-sm font-semibold text-neutral-600 active:bg-neutral-100">
            지우기
          </button>
        </div>
      )}

      {words && autoWords.length > 0 && (
        <div className="mb-4 rounded-2xl bg-forest-soft px-4 py-3" data-testid="autobox">
          <p className="text-sm leading-relaxed text-ink">
            예전 버전의 <b>자동 저장</b>으로 들어온 단어가 <b>{autoWords.length}개</b> 있어요. 이제는 <b>직접 북마크한 단어만</b> 단어장에 담겨요.
          </p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => void removeAuto()} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white">
              자동 저장 단어 지우기
            </button>
            <button type="button" onClick={() => void keepAuto()} className="rounded-full border border-neutral-300 bg-paper px-4 py-2 text-sm font-semibold text-neutral-700">
              모두 남기기
            </button>
          </div>
        </div>
      )}

      {words && words.length > 0 && (
        <label className="relative mb-4 block">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="단어 · 뜻 · 문장 검색"
            className="w-full rounded-2xl border border-neutral-200 bg-paper py-3 pl-10 pr-3 text-[16px]"
          />
        </label>
      )}

      {words && todo.length > 0 && (
        <div className="mb-4 rounded-2xl bg-forest-soft px-4 py-3" data-testid="fillbox">
          <p className="text-sm leading-relaxed text-forest">
            <b>{todo.length}개</b> 단어의 뜻 · 어원이 아직 비어 있거나 예전 방식이에요.
            {!getSettings().geminiKey && ' (AI 키가 없으면 Wiktionary 번역표로 채워요)'}
          </p>
          <button
            type="button"
            onClick={() => void fillAll()}
            disabled={!!fill}
            className="mt-2 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {fill ? `채우는 중… ${fill.done} / ${fill.total}` : '뜻 채우기'}
          </button>
        </div>
      )}

      {note && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">{note}</p>}

      {words === null ? null : words.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-paper px-6 py-12 text-center">
          <Bookmark className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">저장한 단어가 없어요</p>
          <p className="mt-1 text-sm leading-relaxed text-neutral-500">
            책을 읽다가 단어를 누르고
            <br />
            카드의 <b>북마크 버튼</b>을 누르면 이곳에 담겨요.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-neutral-500">「{q}」에 맞는 단어가 없어요.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-paper" data-testid="wordlist">
          {shown.map((w) => {
            const poses = [...new Set(w.meanings?.map((m) => POS_KO[m.pos] ?? m.pos) ?? (w.pos ? [w.pos] : []))].slice(0, 2)
            return (
              <li key={w.key} className={`relative py-3 pr-4 ${selecting ? 'pl-12' : 'pl-4'}`} data-testid="worditem" data-picked={selecting ? picked.has(w.key) : undefined}>
                {selecting && (
                  <>
                    <span aria-hidden className={`absolute left-4 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border-2 ${picked.has(w.key) ? 'border-forest bg-forest text-white' : 'border-neutral-300 bg-white'}`}>
                      {picked.has(w.key) && <Check size={15} />}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPicked((cur) => {
                          const n = new Set(cur)
                          if (n.has(w.key)) n.delete(w.key)
                          else n.add(w.key)
                          return n
                        })
                      }
                      aria-label={`${w.word} ${picked.has(w.key) ? '선택 해제' : '선택'}`}
                      aria-pressed={picked.has(w.key)}
                      data-testid="pick-word"
                      className="absolute inset-0 z-10"
                    />
                  </>
                )}
                {/* 줄 1: 단어 · 발음기호 · 스피커 …… 삭제 */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailKey(w.key)}
                    aria-label={`${w.word} 자세히 보기`}
                    className="flex min-w-0 shrink items-baseline gap-2 text-left"
                  >
                    <span className="min-w-0 truncate text-[19px] font-bold">{w.word}</span>
                    {w.phonetic && <span className="min-w-0 shrink-[6] truncate text-sm text-neutral-500">{w.phonetic}</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => play(w)}
                    aria-label={`${w.word} 발음 듣기`}
                    className="flex-none rounded-full p-1.5 text-forest active:bg-forest-soft"
                  >
                    <Volume2 size={19} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(w).catch(() => undefined)}
                    aria-label={`${w.word} 삭제`}
                    className="ml-auto flex-none rounded-lg px-2 py-1 text-sm font-semibold text-neutral-400 active:bg-red-50 active:text-red-700"
                  >
                    삭제
                  </button>
                </div>
                {/* 줄 2: 품사 + 바로 옆에 뜻 */}
                <button type="button" onClick={() => setDetailKey(w.key)} className="mt-1 flex w-full items-baseline gap-2 text-left" aria-label={`${w.word} 뜻 자세히 보기`}>
                  {poses.length > 0 && (
                    <span className="flex-none rounded-full bg-forest-soft px-2 py-0.5 text-xs font-semibold text-forest" data-testid="pos">
                      {poses.join('·')}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 text-[16px] leading-snug text-forest" data-testid="ko">
                    {w.ko ? <b>{w.ko}</b> : <span className="text-sm text-neutral-400">뜻 없음</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {detail && (
        <WordDetail
          w={detail}
          busy={busyKey === detail.key}
          onClose={() => setDetailKey(null)}
          onPlay={() => play(detail)}
          onOpenSource={() => onOpenBook(detail.bookId, detail.loc)}
          onRefill={() => void refill(detail)}
          onSentKo={() => void showSentKo(detail)}
          onDelete={() => remove(detail).then(() => setDetailKey(null), () => undefined)}
        />
      )}

      {selecting && words && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-paper px-4 pt-2.5 shadow-[0_-6px_20px_rgba(0,0,0,0.08)]"
          style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}
          data-testid="select-bar"
        >
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-forest" data-testid="select-count">
              {pickedCount}개 선택
            </span>
            <button
              type="button"
              onClick={() => setPicked((cur) => (shown.every((w) => cur.has(w.key)) ? new Set() : new Set(shown.map((w) => w.key))))}
              data-testid="select-all"
              className="flex-none rounded-full border border-neutral-300 px-3 py-2 text-sm font-semibold text-neutral-700 active:bg-neutral-100"
            >
              {shown.length > 0 && shown.every((w) => picked.has(w.key)) ? '전체 해제' : '전체 선택'}
            </button>
            <button
              type="button"
              disabled={pickedCount === 0}
              onClick={() => {
                setScope('pick')
                setStarting(true)
              }}
              data-testid="select-start"
              className="flex flex-none items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              <GraduationCap size={16} />
              학습하기
            </button>
          </div>
        </div>
      )}
      {starting && words && (
        <Dialog title="학습하기" onClose={() => setStarting(false)} testId="study-dialog">
          <div className="grid grid-cols-3 gap-2 text-center" data-testid="study-stats">
            {(
              [
                [dueCount, '오늘 복습'],
                [words.filter(isNew).length, '새 단어'],
                [masteredCount, '외운 단어'],
              ] as const
            ).map(([n, t]) => (
              <div key={t} className="rounded-2xl border border-neutral-200 bg-paper py-2.5">
                <b className="block text-xl text-forest">{n}</b>
                <span className="text-[11px] text-neutral-500">{t}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-neutral-500">내 단어 단계 (전체 {words.length}개)</p>
          <div className="mt-1.5 flex h-3 flex-none overflow-hidden rounded-full bg-neutral-100" data-testid="level-bar">
            {levelParts.map((p) => (
              <i key={p.t} className="block h-full" style={{ width: `${(p.n / Math.max(1, words.length)) * 100}%`, background: p.c }} title={`${p.t} ${p.n}개`} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] text-neutral-400">
            {levelParts.map((p) => (
              <span key={p.t}>
                {p.t} {p.n}
              </span>
            ))}
          </div>
          <p className="mb-1.5 mt-3 text-xs font-bold text-forest">복습할 단어</p>
          {scope === 'pick' ? (
            <p className="rounded-xl bg-forest-soft px-3 py-2.5 text-sm font-semibold text-forest" data-testid="scope-pick-note">
              직접 고른 {pickedCount}개로 학습해요
            </p>
          ) : (
            <div className="flex gap-1.5" data-testid="scope-seg">
              {(
                [
                  ['due', `오늘 복습 ${dueCount}`, dueCount === 0],
                  ['all', `전체 ${words.length}`, false],
                  ['pick', '직접 고르기', false],
                ] as const
              ).map(([k, label, off]) => (
                <button
                  key={k}
                  type="button"
                  disabled={off}
                  aria-pressed={scope === k}
                  data-testid={`scope-${k}`}
                  onClick={() => {
                    if (k === 'pick') {
                      // 목록으로 돌아가 단어를 고른다
                      setStarting(false)
                      setSelecting(true)
                      return
                    }
                    setScope(k)
                  }}
                  className={`flex-1 rounded-xl border-[1.5px] px-1 py-2 text-center text-[13px] font-bold disabled:opacity-40 ${scope === k ? 'border-forest bg-forest-soft text-forest' : 'border-neutral-300 bg-white text-neutral-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-sm text-neutral-500" data-testid="scope-desc">
            {scope === 'due'
              ? `오늘 복습할 단어 ${dueCount}개(한 번에 최대 20개)를 일정대로 복습해요.`
              : scope === 'all'
                ? `저장한 단어 전체 ${Math.min(words.length, 100)}개를 섞어서 연습해요. 복습 일정에는 반영되지 않아요.`
                : `고른 ${pickedCount}개를 연습해요. 복습 일정에는 반영되지 않아요.`}
            {dueCount === 0 && scope !== 'pick' && nextDueText(words, Date.now()) && <span> 다음 복습은 {nextDueText(words, Date.now())}이에요.</span>}
            {studyStreak() > 0 && <span className="ml-1 font-semibold text-forest">· {studyStreak()}일 연속 복습 중</span>}
          </p>
          <div className="mt-3 grid gap-2">
            {(
              [
                ['mixed', '섞어서 복습', '단어마다 방식이 바뀌고, 잘 아는 단어일수록 어려운 방식으로 나와요', true],
                ['choice', '뜻 고르기', '문장 속 단어의 뜻을 보기 4개에서 골라요', false],
                ['listen', '듣고 쓰기', '발음을 듣고 철자를 직접 써요', false],
                ['cloze', '빈칸 채우기', '문장의 빈칸에 단어를 직접 써요', false],
                ['meaning', '뜻 맞히기', '카드를 보고 스스로 뜻을 떠올려요', false],
              ] as const
            ).map(([m, t, d, rec]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setStarting(false)
                  const list = scope === 'all' ? words : scope === 'pick' ? words.filter((w) => picked.has(w.key)) : undefined
                  setStudying({ mode: m, practice: scope !== 'due', list })
                }}
                data-testid={`study-${m}`}
                className={`rounded-2xl border-2 px-4 py-3 text-left active:bg-forest-soft ${rec ? 'border-forest bg-forest-soft' : 'border-forest/30'}`}
              >
                <span className="flex items-center justify-between">
                  <span className="text-[17px] font-bold text-forest">{t}</span>
                  {rec && <span className="rounded-full bg-forest px-2 py-0.5 text-[10.5px] font-bold text-white">추천</span>}
                </span>
                <span className="block text-sm text-neutral-500">{d}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  )
}

/** 자세히 보는 화면: 문장 전체 · 문장 해석 · 한국어 뜻 번역표 · 영어 뜻 · 어원 · 링크 · 원문 보기 */
function WordDetail({
  w,
  busy,
  onClose,
  onPlay,
  onOpenSource,
  onRefill,
  onSentKo,
  onDelete,
}: {
  w: WordRecord
  busy: boolean
  onClose: () => void
  onPlay: () => void
  onOpenSource: () => void
  onRefill: () => void
  onSentKo: () => void
  onDelete: () => void
}) {
  const poses = [...new Set(w.meanings?.map((m) => POS_KO[m.pos] ?? m.pos) ?? (w.pos ? [w.pos] : []))]
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-paper" data-testid="worddetail" role="dialog" aria-label={`${w.word} 자세히 보기`}>
      <div className="sticky top-0 z-10 flex items-center gap-1 border-b border-neutral-200 bg-paper px-2" style={{ paddingTop: 'var(--safe-top)', height: 'calc(52px + var(--safe-top))' }}>
        <button type="button" onClick={onClose} aria-label="단어장으로" className="rounded-xl p-2 text-forest active:bg-neutral-100">
          <ChevronLeft size={24} />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-bold">단어 자세히 보기</h2>
      </div>

      <div className="mx-auto max-w-xl space-y-5 px-4 pb-16 pt-5">
        <div>
          <div className="flex items-center gap-2">
            <p className="min-w-0 break-words text-3xl font-bold">{w.word}</p>
            <button type="button" onClick={onPlay} aria-label="발음 듣기" className="flex-none rounded-full bg-forest-soft p-2.5 text-forest active:bg-forest/20">
              <Volume2 size={20} />
            </button>
          </div>
          {w.phonetic && <p className="text-neutral-500">{w.phonetic}</p>}
          <p className="mt-2 text-[18px] leading-snug text-forest">
            {poses.length > 0 && <span className="mr-2 rounded-full bg-forest-soft px-2 py-0.5 text-sm font-semibold">{poses.join('·')}</span>}
            {w.ko ? <b>{w.ko}</b> : <span className="text-sm text-neutral-400">한국어 뜻 없음 — 아래 「다시 가져오기」를 눌러 보세요</span>}
          </p>
          {w.koOther && w.koOther.length > 0 && <p className="text-sm text-neutral-600">다른 뜻: {w.koOther.join(' · ')}</p>}
        </div>

        <section className="rounded-2xl bg-paper p-4" data-testid="detail-sentence">
          <p className="font-serif text-[16px] leading-relaxed text-neutral-700">
            <Sentence text={w.sentence} word={w.tapped} />
          </p>
          {w.sentenceKo ? (
            <p className="mt-3 border-t border-neutral-100 pt-3 text-[15px] leading-relaxed" data-testid="vocab-sent-ko">
              {w.sentenceKo}
            </p>
          ) : (
            <button
              type="button"
              onClick={onSentKo}
              disabled={busy}
              className="mt-3 rounded-full border border-forest/30 px-3 py-1.5 text-[13px] font-semibold text-forest disabled:opacity-50"
            >
              {busy ? '해석 중…' : '문장 해석 보기'}
            </button>
          )}
          <div className="mt-2">
            <SentenceMapPanel sentence={w.sentence} phrase={w.tapped} bookTitle={w.bookTitle} />
          </div>
          <p className="mt-3 text-xs text-neutral-400">
            {w.bookTitle} · {fmt(w.savedAt)}
          </p>
        </section>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onOpenSource}
            data-testid="open-source"
            className="flex-1 rounded-2xl border border-neutral-300 bg-paper py-3 text-[15px] font-semibold active:bg-neutral-100"
          >
            원문 보기
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-2xl border border-neutral-300 bg-paper px-6 py-3 text-[15px] font-semibold text-red-700 active:bg-red-50"
          >
            삭제
          </button>
        </div>

        {w.koSenses && w.koSenses.length > 0 && (
          <section>
            <p className="text-sm font-bold text-forest">
              한국어 뜻 <span className="font-normal text-neutral-400">· {SRC_LABEL[w.koSource ?? 'wiktionary']}</span>
            </p>
            <ul className="mt-1 space-y-1">
              {w.koSenses.map((s, i) => (
                <li key={i} className="text-[15px] leading-snug">
                  {s.gloss && <span className="text-neutral-500">{s.gloss} → </span>}
                  <b className="text-forest">{s.ko.join(', ')}</b>
                </li>
              ))}
            </ul>
          </section>
        )}

        {w.meanings && w.meanings.length > 0 && (
          <section>
            <p className="text-sm font-bold text-forest">영어 뜻</p>
            {w.meanings.map((m) => (
              <div key={m.pos} className="mt-1.5">
                <p className="text-xs font-semibold text-neutral-500">{POS_KO[m.pos] ? `${POS_KO[m.pos]} · ${m.pos}` : m.pos}</p>
                <ol className="list-decimal space-y-1 pl-5 text-[15px] leading-relaxed">
                  {m.defs.map((d, i) => (
                    <li key={i}>
                      <GlossText text={d.def} bookId={w.bookId} bookTitle={w.bookTitle} />
                      {d.example && <GlossText text={`“${d.example}”`} className="font-serif italic text-neutral-500" bookId={w.bookId} bookTitle={w.bookTitle} />}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        )}

        {w.etymology && (
          <section>
            <p className="text-sm font-bold text-forest">
              어원 <span className="font-normal text-neutral-400">· 영문(Wiktionary)</span>
            </p>
            <p className="mt-1 text-[15px] leading-relaxed text-neutral-700">{w.etymology}</p>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {dictLinks(w.word).map((l) => (
            <a
              key={l.label}
              href={l.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-forest/30 px-2.5 py-1.5 text-[13px] font-semibold text-forest active:bg-forest-soft"
            >
              {l.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onRefill}
            disabled={busy}
            className="ml-auto flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-1.5 text-[13px] font-semibold text-neutral-600 disabled:opacity-50"
          >
            <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
            다시 가져오기
          </button>
        </div>
      </div>
    </div>
  )
}
