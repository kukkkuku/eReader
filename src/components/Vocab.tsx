import { useCallback, useEffect, useState } from 'react'
import { Bookmark, Search, Trash2, Volume2 } from 'lucide-react'
import { deleteWord, listWords } from '../lib/db'
import { dictLinks } from '../lib/links'
import { pronounce } from '../lib/speak'
import type { WordRecord } from '../lib/types'
import Sentence from './Sentence'

function fmt(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export default function Vocab({ onChange }: { onChange: (n: number) => void }) {
  const [words, setWords] = useState<WordRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [note, setNote] = useState('')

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

  const term = q.trim().toLowerCase()
  const shown = (words ?? []).filter(
    (w) => !term || w.word.toLowerCase().includes(term) || (w.ko ?? '').includes(term) || w.sentence.toLowerCase().includes(term),
  )

  return (
    <div>
      <header className="mb-4 flex items-baseline justify-between">
        <h1 className="text-3xl font-bold text-forest">단어장</h1>
        {words && <span className="text-sm text-neutral-500">{words.length}개</span>}
      </header>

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

      {note && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">{note}</p>}

      {words === null ? null : words.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
          <Bookmark className="mx-auto mb-3 text-forest" size={36} />
          <p className="font-semibold">저장한 단어가 없어요</p>
          <p className="mt-1 text-sm leading-relaxed text-neutral-500">
            책을 읽다가 단어를 누르면 이곳에 쌓여요.
            <br />
            (설정에서 자동 저장을 끌 수도 있어요)
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-neutral-500">「{q}」에 맞는 단어가 없어요.</p>
      ) : (
        <ul className="space-y-3" data-testid="wordlist">
          {shown.map((w) => {
            const isOpen = open === w.key
            return (
              <li key={w.key} className="rounded-2xl border border-neutral-200 bg-white p-4" data-testid="worditem">
                <div className="flex items-start gap-2">
                  <button type="button" onClick={() => setOpen(isOpen ? null : w.key)} className="min-w-0 flex-1 text-left" aria-expanded={isOpen}>
                    <span className="block break-words text-xl font-bold">{w.word}</span>
                    {w.phonetic && <span className="block text-sm text-neutral-500">{w.phonetic}</span>}
                    <span className="mt-1 block text-[16px] text-forest">
                      {w.ko ? (
                        <>
                          {w.pos && <span className="mr-1.5 text-sm text-forest/70">{w.pos}</span>}
                          <b>{w.ko}</b>
                        </>
                      ) : (
                        <span className="text-sm text-neutral-400">한국어 뜻 없음(카드에서 다시 누르면 채워져요)</span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => play(w)}
                    aria-label={`${w.word} 발음 듣기`}
                    className="flex-none rounded-full bg-forest-soft p-2.5 text-forest active:bg-forest/20"
                  >
                    <Volume2 size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(w)}
                    aria-label={`${w.word} 삭제`}
                    className="flex-none rounded-full p-2.5 text-neutral-400 active:bg-neutral-100"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>

                <p className={`mt-2 font-serif text-sm leading-relaxed text-neutral-600 ${isOpen ? '' : 'line-clamp-2'}`}>
                  <Sentence text={w.sentence} word={w.tapped} />
                </p>
                <p className="mt-1 text-xs text-neutral-400">
                  {w.bookTitle} · {fmt(w.savedAt)}
                  {w.auto ? ' · 자동 저장' : ''}
                </p>

                {isOpen && (
                  <div className="mt-3 space-y-3 border-t border-neutral-100 pt-3">
                    {w.enDef && <p className="text-[15px] leading-relaxed">{w.enDef}</p>}
                    <div className="flex flex-wrap gap-1.5">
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
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
