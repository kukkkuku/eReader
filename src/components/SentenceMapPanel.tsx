import { useEffect, useRef, useState } from 'react'
import { Map as MapIcon, Send } from 'lucide-react'
import { buildAskText, sendToAi } from '../lib/askAi'
import { MAP_ASK, SLOT_INFO, verbCountOk, type MapChunk, type SentenceMap } from '../lib/sentenceMap'
import { getSettings } from '../lib/settings'
import { analyzeSentence } from '../lib/translate'

interface Props {
  sentence: string
  /** 고른 단어 · 구절(키가 없어 AI 앱으로 보낼 때 같이 보낸다) */
  phrase?: string
  bookTitle?: string
  onOpenSettings?: () => void
}

type St = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; data: SentenceMap } | { kind: 'error'; msg: string } | { kind: 'nokey'; note?: string }

// 칸 색: 뼈대 = 파랑, 동사 = 빨강, 부사 거품(①③⑥) = 주황, 형용사 거품(②-1 ⑤-1) = 초록. 밝은 · 어두운 화면 둘 다 읽히는 500 계열
const TONE = {
  bone: { label: 'text-blue-500', line: 'border-blue-500' },
  verb: { label: 'text-red-500', line: 'border-red-500' },
  adv: { label: 'text-orange-500', line: 'border-orange-400' },
  adj: { label: 'text-emerald-500', line: 'border-emerald-500' },
  link: { label: 'text-neutral-500', line: 'border-neutral-400' },
  extra: { label: 'text-orange-500', line: 'border-orange-400' },
} as const

function Chunk({ c }: { c: MapChunk }) {
  const info = SLOT_INFO[c.slot]
  const tone = TONE[info.group]
  const label = `${info.num ? `${info.num} ` : ''}${c.kind || info.name}`
  if (c.inner && c.inner.length > 1) {
    return (
      <span className="inline-flex flex-col items-start" data-slot={c.slot}>
        <span className={`inline-flex flex-wrap items-start gap-x-1.5 gap-y-2 rounded-lg border-[1.5px] border-dashed ${tone.line} px-1.5 py-1`}>
          {c.inner.map((x, i) => (
            <Chunk key={i} c={x} />
          ))}
        </span>
        <span className={`mt-0.5 whitespace-nowrap text-[11px] font-bold ${tone.label}`}>
          {label} · {c.slot === 'extra' ? '속 나눠 보기' : '안에서 한 바퀴 더'}{c.ko ? ` · ${c.ko}` : ''}
        </span>
      </span>
    )
  }
  const bubble = info.group === 'adv' || info.group === 'adj' || info.group === 'extra'
  return (
    <span className="inline-flex flex-col items-center" data-slot={c.slot}>
      <span
        className={
          bubble
            ? `rounded border-[1.5px] ${tone.line} px-1 font-serif text-[15px] leading-snug text-ink`
            : info.group === 'link'
              ? 'font-serif text-[15px] italic leading-snug text-neutral-500'
              : `border-b-2 ${tone.line} font-serif text-[15px] leading-snug text-ink`
        }
      >
        {c.text}
      </span>
      <span className={`mt-0.5 whitespace-nowrap text-[11px] font-bold ${tone.label}`}>{label}</span>
      {c.ko && <span className="max-w-[12rem] text-center text-[11px] leading-tight text-neutral-500">{c.ko}</span>}
    </span>
  )
}

function Legend() {
  const dot = (cls: string, txt: string) => (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm border-2 ${cls}`} />
      {txt}
    </span>
  )
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-500">
      {dot('border-blue-500', '뼈대')}
      {dot('border-red-500', '동사')}
      {dot('border-orange-400', '부사 거품(①③⑥)')}
      {dot('border-emerald-500', '형용사 거품(②-1 ⑤-1)')}
    </p>
  )
}

/** 「문장 지도」: 문장을 뼈대 + 거품으로 나눠 칸 번호와 함께 보여 준다(설정의 Gemini 키로 분석) */
export default function SentenceMapPanel({ sentence, phrase, bookTitle, onOpenSettings }: Props) {
  const [st, setSt] = useState<St>({ kind: 'idle' })
  const box = useRef<HTMLDivElement>(null)
  const ac = useRef<AbortController | null>(null)

  useEffect(() => {
    setSt({ kind: 'idle' })
    return () => ac.current?.abort()
  }, [sentence])
  useEffect(() => {
    if (st.kind === 'ok' || st.kind === 'nokey') box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [st.kind])

  const run = () => {
    if (st.kind === 'ok' || st.kind === 'nokey') {
      setSt({ kind: 'idle' })
      return
    }
    if (!getSettings().geminiKey) {
      setSt({ kind: 'nokey' })
      return
    }
    setSt({ kind: 'loading' })
    ac.current?.abort()
    const c = new AbortController()
    ac.current = c
    const timer = window.setTimeout(() => c.abort(), 60_000)
    analyzeSentence(sentence, c.signal)
      .then((data) => setSt({ kind: 'ok', data }))
      .catch((e: Error) => {
        if (e.name === 'AbortError') setSt({ kind: 'error', msg: '분석이 너무 오래 걸려서 멈췄어요. 「다시 분석」을 누르거나 AI 앱으로 보내 보세요.' })
        else setSt({ kind: 'error', msg: `${e.message || '분석하지 못했어요.'}` })
      })
      .finally(() => window.clearTimeout(timer))
  }

  const sendApp = async () => {
    const r = await sendToAi(buildAskText({ phrase: phrase || sentence, sentence, bookTitle, question: MAP_ASK }))
    if (r === 'pick') setSt({ kind: 'nokey', note: '질문을 복사해 뒀어요. Claude · ChatGPT 앱이나 사이트에 붙여넣으세요.' })
    else if (r === 'shared') setSt({ kind: 'nokey', note: '보낼 앱을 고르세요. 질문이 안 들어가 있으면 붙여넣기 하면 돼요(복사해 뒀어요).' })
  }

  const btn = 'flex items-center gap-1 rounded-full border border-forest/30 bg-paper px-3 py-1 text-[13px] font-semibold text-forest active:bg-forest-soft disabled:opacity-50'
  return (
    <div className="mt-1.5" data-testid="sentence-map">
      <button type="button" onClick={run} disabled={st.kind === 'loading'} className={btn} data-testid="map-btn">
        <MapIcon size={14} />
        {st.kind === 'ok' || st.kind === 'nokey' ? '분석 접기' : st.kind === 'loading' ? '분석 중…(10~20초)' : st.kind === 'error' ? '다시 분석' : '문장 분석'}
      </button>

      {st.kind === 'error' && (
        <div className="mt-2">
          <p className="text-sm text-red-700">{st.msg}</p>
          <button type="button" onClick={() => void sendApp()} className={`${btn} mt-1.5`}>
            <Send size={13} /> AI 앱으로 보내 분석받기
          </button>
        </div>
      )}

      {st.kind === 'nokey' && (
        <div ref={box} className="mt-2 rounded-xl bg-white px-3 py-2.5" data-testid="map-nokey">
          <p className="text-[13px] leading-relaxed text-neutral-600">
            앱 안에서 바로 분석하려면 설정에 Gemini 키가 있어야 해요. 지금은 같은 지도 형식으로 답해 달라는 질문을 쓰고 있는 AI 앱으로 보낼 수 있어요.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => void sendApp()} className="flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-[13px] font-semibold text-white active:bg-forest-dark">
              <Send size={13} /> AI 앱으로 보내기
            </button>
            {onOpenSettings && (
              <button type="button" onClick={onOpenSettings} className={btn}>
                Gemini 키 넣기
              </button>
            )}
          </div>
          {st.note && <p className="mt-1.5 text-xs text-neutral-500">{st.note}</p>}
        </div>
      )}

      {st.kind === 'ok' && (
        <div ref={box} className="mt-2 space-y-3 rounded-xl bg-white px-3 py-3" data-testid="map-result">
          <Legend />
          <div className="flex flex-wrap items-start gap-x-2 gap-y-3" data-testid="map-chunks">
            {st.data.chunks.map((c, i) => (
              <Chunk key={i} c={c} />
            ))}
          </div>

          {st.data.skeleton && (
            <div className="border-t border-neutral-100 pt-2.5">
              <p className="text-[11px] font-bold text-blue-500">거품을 걷어 낸 뼈대{st.data.form ? ` · ${st.data.form}` : ''}</p>
              <p className="font-serif text-[15px] text-ink" data-testid="map-skeleton">
                {st.data.skeleton}
              </p>
              {st.data.skeletonKo && <p className="text-[13px] text-neutral-600">{st.data.skeletonKo}</p>}
            </div>
          )}

          {st.data.verbs.length > 0 && (
            <div className="text-[13px] leading-relaxed text-neutral-700" data-testid="map-count">
              <p>
                <b className="text-red-500">진짜 동사 {st.data.verbs.length}개</b> {st.data.verbs.join(' · ')}
              </p>
              <p>
                <b className="text-neutral-600">이어 주는 말 {st.data.links.length}개</b> {st.data.links.length ? st.data.links.join(' · ') : '없음'}
              </p>
              <p className={verbCountOk(st.data) ? 'text-emerald-600' : 'text-orange-600'}>
                {verbCountOk(st.data)
                  ? `${st.data.links.length} + 1 = ${st.data.verbs.length} 맞아요`
                  : `${st.data.links.length} + 1 ≠ ${st.data.verbs.length} — 생략된 that이나 관계사가 있는지 찾아보세요`}
              </p>
              {st.data.countNote && <p className="text-neutral-500">{st.data.countNote}</p>}
            </div>
          )}

          {st.data.reading.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-forest">앞에서부터 덩어리로 읽기</p>
              <p className="text-[14px] leading-relaxed text-ink">{st.data.reading.join(' / ')}</p>
            </div>
          )}

          {st.data.traps.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-orange-500">헷갈리기 쉬운 곳</p>
              <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-neutral-700">
                {st.data.traps.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-neutral-400">AI(Gemini) 분석이라 틀릴 수 있어요. 칸 번호는 「영어 평서문 구조 지도」 기준이에요.</p>
        </div>
      )}
    </div>
  )
}
