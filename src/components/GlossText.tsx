import { useState } from 'react'
import { translateSentenceKo, translateWordKo, type KoSentence, type KoWord } from '../lib/translate'
import InfoTip from './InfoTip'

type St<T> = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; data: T } | { kind: 'error'; msg: string }

/**
 * 사전의 영어 뜻 · 예문 한 덩어리. 모르는 단어를 누르면 그 자리에서 한국어 뜻이 나오고, 「해석」을 누르면 이 문장의 한국어 해석이 나온다.
 * (글자를 누르면 풀이 · 예문 안의 단어도 다시 찾아볼 수 있다)
 */
export default function GlossText({ text, className = '' }: { text: string; className?: string }) {
  const [word, setWord] = useState<{ w: string; st: St<KoWord> } | null>(null)
  const [sent, setSent] = useState<St<KoSentence>>({ kind: 'idle' })
  const parts = text.split(/([A-Za-z][A-Za-z'’-]*)/)

  const tap = (w: string) => {
    if (word?.w === w) {
      setWord(null)
      return
    }
    setWord({ w, st: { kind: 'loading' } })
    translateWordKo(w.toLowerCase(), text)
      .then((data) => setWord((cur) => (cur && cur.w === w ? { w, st: { kind: 'ok', data } } : cur)))
      .catch((e: Error) => setWord((cur) => (cur && cur.w === w ? { w, st: { kind: 'error', msg: e.message || '뜻을 찾지 못했어요.' } } : cur)))
  }

  const toggleSentence = () => {
    if (sent.kind === 'ok') {
      setSent({ kind: 'idle' })
      return
    }
    if (sent.kind === 'loading') return
    setSent({ kind: 'loading' })
    const ac = new AbortController()
    const timer = window.setTimeout(() => ac.abort(), 30_000)
    translateSentenceKo(text, ac.signal)
      .then((data) => setSent({ kind: 'ok', data }))
      .catch((e: Error) => setSent({ kind: 'error', msg: e.name === 'AbortError' ? '해석이 너무 오래 걸려요. 다시 눌러 주세요.' : e.message || '해석하지 못했어요.' }))
      .finally(() => window.clearTimeout(timer))
  }

  return (
    <span className={`block ${className}`}>
      <span>
        {parts.map((p, i) =>
          i % 2 === 1 ? (
            <button
              key={i}
              type="button"
              onClick={() => tap(p)}
              data-testid="gloss-word"
              className={`inline cursor-pointer rounded-sm p-0 text-left underline decoration-neutral-300 decoration-dotted underline-offset-2 active:bg-yellow-200 ${word?.w === p ? 'bg-yellow-200' : ''}`}
              style={{ font: 'inherit', color: 'inherit' }}
            >
              {p}
            </button>
          ) : (
            p
          ),
        )}
      </span>{' '}
      <button
        type="button"
        onClick={toggleSentence}
        disabled={sent.kind === 'loading'}
        data-testid="gloss-sent"
        className="ml-0.5 inline-block whitespace-nowrap rounded-full border border-forest/30 bg-paper px-2 py-px align-baseline font-sans text-[12px] font-semibold not-italic text-forest active:bg-forest-soft disabled:opacity-50"
      >
        {sent.kind === 'ok' ? '해석 접기' : sent.kind === 'loading' ? '해석 중…' : sent.kind === 'error' ? '다시 시도' : '해석'}
      </button>
      {word && (
        <span className="mt-1 block rounded-lg bg-forest-soft px-2.5 py-1.5 font-sans text-[14px] not-italic leading-snug text-ink" data-testid="gloss-panel">
          <b className="text-forest">{word.w}</b>
          {word.st.kind === 'loading' && <span className="ml-2 text-neutral-500">뜻 찾는 중…</span>}
          {word.st.kind === 'error' && <span className="ml-2 text-red-700">{word.st.msg}</span>}
          {word.st.kind === 'ok' && (
            <>
              <span className="ml-2">
                {word.st.data.pos && <span className="mr-1 text-forest/70">{word.st.data.pos}</span>}
                <b>{word.st.data.meaning}</b>
                {word.st.data.other.length > 0 && <span className="text-neutral-600"> · {word.st.data.other.join(' · ')}</span>}
              </span>
              {word.st.data.note && (
                <span className="ml-1 align-middle">
                  <InfoTip warn up label="설명 보기">
                    {word.st.data.note}
                  </InfoTip>
                </span>
              )}
            </>
          )}
        </span>
      )}
      {sent.kind === 'ok' && (
        <span className="mt-1 block font-sans text-[14px] not-italic leading-relaxed text-ink" data-testid="gloss-ko">
          {sent.data.ko}
          {sent.data.note && (
            <span className="ml-1 align-middle">
              <InfoTip warn up label="설명 보기">
                {sent.data.note}
              </InfoTip>
            </span>
          )}
        </span>
      )}
      {sent.kind === 'error' && <span className="mt-1 block font-sans text-[13px] not-italic text-red-700">{sent.msg}</span>}
    </span>
  )
}
