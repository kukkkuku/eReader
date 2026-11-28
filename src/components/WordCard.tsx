import { useEffect, useState } from 'react'
import { ExternalLink, Volume2, X } from 'lucide-react'
import { lookupDictionary, lookupEtymology, type DictEntry } from '../lib/dictionary'
import { dictLinks } from '../lib/links'
import { pronounce } from '../lib/speak'

interface Props {
  word: string
  sentence: string
  /** 누른 단어를 가리지 않도록 카드를 위 또는 아래에 둔다 */
  place: 'top' | 'bottom'
  onClose: () => void
}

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
}

/** 문장 안에서 누른 단어만 굵게 */
function Sentence({ text, word }: { text: string; word: string }) {
  const i = text.toLowerCase().indexOf(word.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <b className="text-forest">{text.slice(i, i + word.length)}</b>
      {text.slice(i + word.length)}
    </>
  )
}

export default function WordCard({ word, sentence, place, onClose }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [ety, setEty] = useState<string | null | undefined>(undefined) // undefined = 불러오는 중

  useEffect(() => {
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
        lookupEtymology(entry.word, ac.signal)
          .then((t) => !ac.signal.aborted && setEty(t))
          .catch(() => !ac.signal.aborted && setEty(null))
      })
      .catch(() => {
        if (ac.signal.aborted) return
        setState({ kind: 'error' })
        setEty(null)
      })
    return () => ac.abort()
  }, [word])

  const entry = state.kind === 'ok' ? state.entry : null
  const shown = entry?.word ?? word.toLowerCase()

  return (
    <section
      role="dialog"
      aria-label={`${word} 뜻`}
      data-testid="wordcard"
      className="absolute inset-x-2 z-20 overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-4 shadow-2xl"
      style={{
        maxHeight: '42%',
        ...(place === 'top'
          ? { top: 'calc(52px + var(--safe-top) + 8px)' }
          : { bottom: 'calc(48px + var(--safe-bottom) + 8px)' }),
      }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-2xl font-bold leading-tight">{shown}</h2>
          {entry && entry.word.toLowerCase() !== word.toLowerCase() && (
            <p className="text-xs text-neutral-400">「{word}」의 원형으로 찾았어요</p>
          )}
          {entry?.phonetic && <p className="mt-0.5 text-neutral-500">{entry.phonetic}</p>}
        </div>
        <button
          type="button"
          onClick={() => pronounce(shown, entry?.audio)}
          aria-label="발음 듣기"
          className="flex-none rounded-full bg-forest-soft p-2.5 text-forest active:bg-forest/20"
        >
          <Volume2 size={22} />
        </button>
        <button type="button" onClick={onClose} aria-label="닫기" className="flex-none rounded-full p-2.5 text-neutral-400 active:bg-neutral-100">
          <X size={22} />
        </button>
      </div>

      {sentence && (
        <div className="mt-2.5 rounded-xl bg-paper px-3 py-2">
          <p className="line-clamp-2 font-serif text-sm leading-relaxed text-neutral-600">
            <Sentence text={sentence} word={word} />
          </p>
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
      {state.kind === 'none' && (
        <p className="mt-4 text-sm leading-relaxed text-neutral-500">
          무료 사전에서 이 단어를 찾지 못했어요. 이름이나 특이한 표현일 수 있어요. 위의 사전 링크로 찾아보세요.
        </p>
      )}
      {state.kind === 'error' && (
        <p className="mt-4 text-sm leading-relaxed text-neutral-500">
          뜻을 불러오지 못했어요. 인터넷 연결을 확인하고 단어를 다시 눌러 보세요. 위의 사전 링크는 그대로 쓸 수 있어요.
        </p>
      )}

      {entry && (
        <div className="mt-4 space-y-4">
          {entry.meanings.map((m) => (
            <div key={m.pos}>
              <p className="text-sm font-bold text-forest">{POS_KO[m.pos] ? `${POS_KO[m.pos]} · ${m.pos}` : m.pos}</p>
              <ol className="mt-1 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed">
                {m.defs.map((d, i) => (
                  <li key={i}>
                    {d.def}
                    {d.example && <p className="mt-0.5 font-serif italic text-neutral-500">“{d.example}”</p>}
                  </li>
                ))}
              </ol>
            </div>
          ))}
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
          <p className="text-xs leading-relaxed text-neutral-400">
            영어 뜻은 Free Dictionary API, 어원은 Wiktionary(CC BY-SA)에서 가져옵니다. 한국어 뜻은 「네이버 사전」, 예문은 Longman, 실제 발음 영상은 YouGlish, 자세한 어원은 Etymonline에서 볼 수 있어요.
          </p>
        </div>
      )}
    </section>
  )
}
