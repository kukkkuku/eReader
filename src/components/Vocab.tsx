import { useCallback, useEffect, useState } from 'react'
import { Bookmark, GraduationCap, RefreshCw, Search, Volume2 } from 'lucide-react'
import { deleteWord, listWords, putWord } from '../lib/db'
import { ENRICH_VERSION, enrichRecord } from '../lib/enrich'
import { dictLinks } from '../lib/links'
import { getSettings } from '../lib/settings'
import { pronounce } from '../lib/speak'
import { isDue, isMastered, nextDueText } from '../lib/srs'
import { translateSentenceKo } from '../lib/translate'
import type { WordLoc, WordRecord } from '../lib/types'
import Sentence from './Sentence'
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
}

function fmt(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

const SRC_LABEL = { gemini: 'AI(문맥)', wiktionary: 'Wiktionary 번역표', mymemory: '무료 자동번역(틀릴 수 있음)' } as const

export default function Vocab({ onChange, onOpenBook }: { onChange: (n: number) => void; onOpenBook: (bookId: string, at?: WordLoc) => void }) {
  const [words, setWords] = useState<WordRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [fill, setFill] = useState<{ done: number; total: number } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [starting, setStarting] = useState(false) // 복습 방식 고르는 창
  const [studying, setStudying] = useState<{ mode: StudyMode; practice: boolean } | null>(null)

  const reload = useCallback(() => {
    void listWords().then((w) => {
      setWords(w)
      onChange(w.length)
    })
  }, [onChange])
  useEffect(reload, [reload])

  const remove = async (w: WordRecord) => {
    if (!confirm(`「${w.word}」을(를) 단어장에서 뺄까요?`)) return
    await deleteWord(w.key)
    reload()
  }

  const play = (w: WordRecord) => {
    setNote('')
    void pronounce(w.word, w.audio).then((r) => {
      if (r.how === 'tts') setNote('기기 음성으로 읽는 중이에요. 소리가 안 들리면 볼륨과 무음 스위치를 확인해 주세요.')
      else if (r.how === 'none') setNote(`소리를 내지 못했어요: ${r.reason}. 설정의 「소리 테스트」로 확인해 보세요.`)
    })
  }

  const dueCount = (words ?? []).filter((w) => isDue(w, Date.now())).length
  const masteredCount = (words ?? []).filter(isMastered).length
  const autoWords = (words ?? []).filter((w) => w.auto)

  // 예전 버전의 자동 저장으로 쌓인 단어 정리
  const removeAuto = async () => {
    if (!confirm(`자동 저장으로 들어온 단어 ${autoWords.length}개를 단어장에서 지울까요?\n직접 북마크한 단어는 그대로 남아요.`)) return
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
        onExit={(changed) => {
          // 복습 결과를 바로 반영(숫자가 이전 값으로 잠깐 보이지 않게)한 뒤 저장소에서 다시 읽는다
          const byKey = new Map(changed.map((w) => [w.key, w]))
          setWords(words.map((w) => byKey.get(w.key) ?? w))
          setStudying(null)
          reload()
        }}
      />
    )
  }

  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-forest">단어장</h1>
        </div>
        {words && words.length > 0 && (
          <button
            type="button"
            onClick={() => setStarting(true)}
            data-testid="study-open"
            className="flex flex-none items-center gap-1.5 rounded-2xl bg-forest px-5 py-3 font-semibold text-white active:bg-forest-dark"
          >
            <GraduationCap size={20} />
            복습 시작
          </button>
        )}
      </header>
      {words && words.length > 0 && (
        <p className="-mt-2 mb-4 text-sm text-neutral-500" data-testid="vocab-stats">
          저장한 단어 <b>{words.length}</b>개 · 복습할 단어 <b className="text-forest">{dueCount}</b>개
          {masteredCount > 0 && <> · 외운 단어 {masteredCount}개</>}
        </p>
      )}

      {words && autoWords.length > 0 && (
        <div className="mb-4 rounded-2xl bg-amber-50 px-4 py-3" data-testid="autobox">
          <p className="text-sm leading-relaxed text-amber-900">
            예전 버전의 <b>자동 저장</b>으로 들어온 단어가 <b>{autoWords.length}개</b> 있어요. 이제는 <b>직접 북마크한 단어만</b> 단어장에 담겨요.
          </p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => void removeAuto()} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white">
              자동 저장 단어 지우기
            </button>
            <button type="button" onClick={() => void keepAuto()} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-700">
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
            className="w-full rounded-2xl border border-neutral-200 bg-white py-3 pl-10 pr-3 text-[16px]"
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
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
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
        <ul className="space-y-3" data-testid="wordlist">
          {shown.map((w) => {
            const isOpen = open === w.key
            const poses = w.meanings?.map((m) => POS_KO[m.pos] ?? m.pos) ?? (w.pos ? [w.pos] : [])
            return (
              <li key={w.key} className="rounded-2xl border border-neutral-200 bg-white p-4" data-testid="worditem">
                <div className="flex items-start gap-2">
                  <button type="button" onClick={() => setOpen(isOpen ? null : w.key)} className="min-w-0 flex-1 text-left" aria-expanded={isOpen}>
                    <span className="block break-words text-xl font-bold">{w.word}</span>
                    {w.phonetic && <span className="block text-sm text-neutral-500">{w.phonetic}</span>}
                    {poses.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {poses.map((p) => (
                          <span key={p} className="rounded-full bg-forest-soft px-2 py-0.5 text-xs font-semibold text-forest">
                            {p}
                          </span>
                        ))}
                      </span>
                    )}
                    <span className="mt-1.5 block text-[17px] leading-snug text-forest">
                      {w.ko ? <b>{w.ko}</b> : <span className="text-sm text-neutral-400">한국어 뜻 없음 — 위의 「뜻 채우기」를 눌러 보세요</span>}
                    </span>
                    {w.koOther && w.koOther.length > 0 && <span className="block text-sm text-neutral-600">다른 뜻: {w.koOther.join(' · ')}</span>}
                    {w.enDef && <span className="mt-1 block text-sm leading-snug text-neutral-600">{w.enDef}</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => play(w)}
                    aria-label={`${w.word} 발음 듣기`}
                    className="flex-none rounded-full bg-forest-soft p-2.5 text-forest active:bg-forest/20"
                  >
                    <Volume2 size={20} />
                  </button>
                </div>

                <p className={`mt-2.5 rounded-xl bg-paper px-3 py-2 font-serif text-sm leading-relaxed text-neutral-600 ${isOpen ? '' : 'line-clamp-2'}`}>
                  <Sentence text={w.sentence} word={w.tapped} />
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  {w.bookTitle} · {fmt(w.savedAt)}
                </p>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBook(w.bookId, w.loc)}
                    data-testid="open-source"
                    className="rounded-2xl border border-neutral-300 bg-white px-5 py-2.5 text-[15px] font-semibold active:bg-neutral-100"
                  >
                    원문 보기
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(w)}
                    aria-label={`${w.word} 삭제`}
                    className="rounded-2xl border border-neutral-300 bg-white px-5 py-2.5 text-[15px] font-semibold text-red-700 active:bg-red-50"
                  >
                    삭제
                  </button>
                </div>

                {isOpen && (
                  <div className="mt-3 space-y-4 border-t border-neutral-100 pt-3" data-testid="worddetail">
                    {w.sentenceKo ? (
                      <p className="text-[15px] leading-relaxed" data-testid="vocab-sent-ko">
                        {w.sentenceKo}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void showSentKo(w)}
                        disabled={busyKey === w.key}
                        className="rounded-full border border-forest/30 px-3 py-1.5 text-[13px] font-semibold text-forest disabled:opacity-50"
                      >
                        {busyKey === w.key ? '해석 중…' : '문장 해석 보기'}
                      </button>
                    )}

                    {w.koSenses && w.koSenses.length > 0 && (
                      <section>
                        <p className="text-sm font-bold text-forest">한국어 뜻 <span className="font-normal text-neutral-400">· {SRC_LABEL[w.koSource ?? 'wiktionary']}</span></p>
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
                                  {d.def}
                                  {d.example && <span className="block font-serif italic text-neutral-500">“{d.example}”</span>}
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))}
                      </section>
                    )}

                    {w.etymology && (
                      <section>
                        <p className="text-sm font-bold text-forest">어원 <span className="font-normal text-neutral-400">· 영문(Wiktionary)</span></p>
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
                        onClick={() => void refill(w)}
                        disabled={busyKey === w.key}
                        className="ml-auto flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-1.5 text-[13px] font-semibold text-neutral-600 disabled:opacity-50"
                      >
                        <RefreshCw size={13} className={busyKey === w.key ? 'animate-spin' : ''} />
                        다시 가져오기
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {starting && words && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setStarting(false)}>
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()} data-testid="study-dialog">
            <h2 className="text-xl font-bold">복습 방식</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {dueCount > 0
                ? `오늘 복습할 단어 ${dueCount}개 (한 번에 최대 20개)`
                : `오늘 복습할 단어를 모두 마쳤어요.${nextDueText(words, Date.now()) ? ` 다음 복습은 ${nextDueText(words, Date.now())}이에요.` : ''}`}
            </p>
            <div className="mt-4 grid gap-2">
              {(
                [
                  ['meaning', '뜻 맞히기', '단어와 문장을 보고 뜻을 떠올려요'],
                  ['cloze', '빈칸 채우기', '문장의 빈칸에 단어를 직접 써요'],
                ] as const
              ).map(([m, t, d]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setStarting(false)
                    setStudying({ mode: m, practice: dueCount === 0 })
                  }}
                  data-testid={`study-${m}`}
                  className="rounded-2xl border-2 border-forest/30 px-4 py-3.5 text-left active:bg-forest-soft"
                >
                  <span className="block text-lg font-bold text-forest">{t}</span>
                  <span className="block text-sm text-neutral-500">{d}</span>
                </button>
              ))}
            </div>
            {dueCount === 0 && <p className="mt-3 text-xs leading-relaxed text-neutral-400">전체 단어로 연습해요. 연습은 복습 일정에 영향을 주지 않아요.</p>}
            <button type="button" onClick={() => setStarting(false)} className="mt-4 w-full rounded-2xl border border-neutral-200 py-3 font-semibold">
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
