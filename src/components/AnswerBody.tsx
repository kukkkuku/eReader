import { Fragment, useMemo, type ReactNode } from 'react'
import { MAP_Q, isMapQ, mapToText, parseMapAnswer, type SentenceMap } from '../lib/sentenceMap'
import type { AiAnswer } from '../lib/types'
import SentenceMapView from './SentenceMapView'

/** 저장한 답이 문장 지도(JSON)면 읽어서 돌려준다 */
export function mapOf(a: Pick<AiAnswer, 'answer' | 'sentence' | 'phrase'>): SentenceMap | null {
  return a.answer.trimStart().startsWith('{') ? parseMapAnswer(a.answer, a.sentence || a.phrase) : null
}
/** 복사할 때 쓰는 글(문장 지도는 사람이 읽는 글로 푼다) */
export function answerPlain(a: Pick<AiAnswer, 'answer' | 'sentence' | 'phrase'>): string {
  const m = mapOf(a)
  return m ? mapToText(m) : a.answer
}

type Block =
  | { t: 'h'; text: string }
  | { t: 'p'; lines: string[] }
  | { t: 'ul'; items: string[] }
  | { t: 'ol'; items: { n: string; text: string }[] }
  | { t: 'table'; rows: string[][] }
  | { t: 'hr' }

const cells = (l: string): string[] | null => {
  const s = l.trim()
  if (s.startsWith('|') && s.indexOf('|', 1) > 0) return s.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
  if (l.includes('\t')) {
    const c = l.split('\t').map((x) => x.trim())
    return c.filter(Boolean).length > 1 ? c : null
  }
  return null
}
const isRule = (c: string[]) => c.every((x) => /^:?-{2,}:?$/.test(x))

/** AI 답(제목 #, 굵게 **, 목록, 표 |)을 그릴 덩어리로 나눈다 */
export function blocksOf(text: string): Block[] {
  const out: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) out.push({ t: 'p', lines: para })
    para = []
  }
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const l = raw.trim()
    const last = out[out.length - 1]
    if (!l || /^```/.test(l)) {
      flush()
      continue
    }
    const h = /^#{1,6}\s+(.+)$/.exec(l)
    if (h) {
      flush()
      out.push({ t: 'h', text: h[1].replace(/\s*#+$/, '') })
      continue
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(l)) {
      flush()
      out.push({ t: 'hr' })
      continue
    }
    const row = cells(raw)
    if (row) {
      if (isRule(row)) continue
      if (!para.length && last?.t === 'table') last.rows.push(row)
      else {
        flush()
        out.push({ t: 'table', rows: [row] })
      }
      continue
    }
    const ul = /^[-*•·]\s+(.+)$/.exec(l)
    if (ul) {
      if (!para.length && last?.t === 'ul') last.items.push(ul[1])
      else {
        flush()
        out.push({ t: 'ul', items: [ul[1]] })
      }
      continue
    }
    const ol = /^(\d{1,2})[.)]\s+(.+)$/.exec(l)
    if (ol) {
      if (!para.length && last?.t === 'ol') last.items.push({ n: ol[1], text: ol[2] })
      else {
        flush()
        out.push({ t: 'ol', items: [{ n: ol[1], text: ol[2] }] })
      }
      continue
    }
    para.push(l)
  }
  flush()
  return out
}

/** 줄 안의 **굵게** · `글자 그대로` */
function inline(t: string): ReactNode {
  return t.split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`)/).map((x, i) => {
    if (/^(\*\*|__)/.test(x) && x.length > 4) return <b key={i}>{x.slice(2, -2)}</b>
    if (x.startsWith('`') && x.length > 2) return (
      <span key={i} className="rounded bg-neutral-100 px-1 font-serif">
        {x.slice(1, -1)}
      </span>
    )
    return <Fragment key={i}>{x}</Fragment>
  })
}

/** AI 답 본문: 문장 지도면 도식으로, 그 밖에는 제목 · 목록 · 표 모양을 살려 보여 준다 */
export default function AnswerBody({ a }: { a: Pick<AiAnswer, 'answer' | 'sentence' | 'phrase' | 'q' | 'by'> }) {
  const map = useMemo(() => mapOf(a), [a.answer, a.sentence, a.phrase]) // eslint-disable-line react-hooks/exhaustive-deps
  const blocks = useMemo(() => (map ? [] : blocksOf(a.answer)), [map, a.answer])
  if (map) return <SentenceMapView data={map} by={a.by} />
  return (
    <div className="space-y-2 break-words text-[15px] leading-relaxed text-ink" data-testid="answer-body">
      {isMapQ(a.q) && (
        <p className="rounded-lg bg-orange-50 px-2.5 py-1.5 text-[12px] leading-relaxed text-orange-700" data-testid="answer-nomap">
          이 답은 글로 받아 와서 도식으로 그릴 수 없어요. 같은 문장을 「{MAP_Q}」로 다시 물으면 그림으로 볼 수 있어요.
        </p>
      )}
      {blocks.map((b, i) => {
        if (b.t === 'h') return (
          <p key={i} className="pt-1 text-[15px] font-bold text-forest">
            {inline(b.text)}
          </p>
        )
        if (b.t === 'hr') return <hr key={i} className="border-neutral-200" />
        if (b.t === 'ul') return (
          <ul key={i} className="list-disc space-y-0.5 pl-5">
            {b.items.map((x, k) => (
              <li key={k}>{inline(x)}</li>
            ))}
          </ul>
        )
        if (b.t === 'ol') return (
          <div key={i} className="space-y-0.5">
            {b.items.map((x, k) => (
              <p key={k} className="flex gap-1.5">
                <span className="flex-none font-bold text-forest">{x.n}.</span>
                <span className="min-w-0">{inline(x.text)}</span>
              </p>
            ))}
          </div>
        )
        if (b.t === 'table') return (
          <div key={i} className="overflow-x-auto">
            <table className="border-collapse text-[13px] leading-snug">
              <tbody>
                {b.rows.map((r, k) => (
                  <tr key={k} className={k === 0 && b.rows.length > 1 ? 'bg-forest-soft font-bold text-forest' : ''}>
                    {r.map((c, m) => (
                      <td key={m} className="border border-neutral-200 px-2 py-1 align-top">
                        {inline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
        return (
          <p key={i}>
            {b.lines.map((l, k) => (
              <Fragment key={k}>
                {k > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
