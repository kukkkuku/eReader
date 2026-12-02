import { useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import type { ArticlePart } from '../lib/article'
import Dialog from './Dialog'

/** 가져온 글을 문단 목록으로 보여 주고, 필요 없는 문단(메뉴 · 플레이어 문구 · 다음 글 목록)은 빼고 잘못 빠진 문단은 되살린다.
 *  사이트마다 군더더기가 달라 자동 정리가 틀릴 수 있어서, 자동으로 뺀 문단도 이유와 함께 보여 준다. */
export default function ParagraphTrim({ text, parts, onDone, onClose }: { text: string; parts?: ArticlePart[]; onDone: (text: string, parts: ArticlePart[]) => void; onClose: () => void }) {
  const initial: ArticlePart[] = parts && parts.length ? parts : text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((t) => ({ t }))
  // gone: 빼기로 한 문단(자동으로 뺀 것은 처음부터 포함)
  const [gone, setGone] = useState<Set<number>>(new Set(initial.flatMap((x, i) => (x.off ? [i] : []))))
  const kept = initial.filter((_, i) => !gone.has(i))
  const auto = initial.filter((x) => x.off).length
  const mark = (idx: number[]) =>
    setGone((cur) => {
      const n = new Set(cur)
      for (const i of idx) n.add(i)
      return n
    })
  const toggle = (i: number) =>
    setGone((cur) => {
      const n = new Set(cur)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k)
  const finish = () =>
    onDone(
      kept.map((x) => x.t).join('\n\n'),
      initial.map((x, i) => (gone.has(i) ? { t: x.t, off: x.off ?? '직접 뺌' } : { t: x.t })),
    )

  return (
    <Dialog
      title="문단 정리"
      subtitle={auto > 0 ? `자동으로 뺀 글 ${auto}개도 이유와 함께 보여요. 잘못 빠진 것은 「넣기」로 되살리세요` : '필요 없는 문단은 「삭제」로 빼세요. 메뉴가 끝에 길게 붙어 있으면 「아래 모두 삭제」가 빨라요'}
      onClose={onClose}
      z={80}
      fit
      testId="para-trim"
      closeTestId="trim-close"
      footer={
        <button type="button" onClick={finish} disabled={kept.length === 0} data-testid="trim-done" className="w-full rounded-2xl bg-forest py-3 font-semibold text-white disabled:opacity-50">
          {`완료 (${kept.length}문단 남김)`}
        </button>
      }
    >
      <ul className="divide-y divide-neutral-100" data-testid="trim-list">
        {initial.map((x, i) => {
          const off = gone.has(i)
          return (
            <li key={i} className={`py-2.5 ${off ? 'opacity-55' : ''}`} data-testid="trim-row" data-gone={off} data-auto={x.off ? 'true' : undefined}>
              <p className={`text-[14px] leading-snug ${off ? 'line-through' : ''}`}>
                <span className="mr-1.5 text-xs font-bold text-neutral-400">{i + 1}</span>
                {x.t.length > 220 ? `${x.t.slice(0, 220)}…` : x.t}
              </p>
              {x.off && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">자동으로 뺐어요 · {x.off}</p>}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {off ? (
                  <button type="button" onClick={() => toggle(i)} data-testid="trim-undo" className="flex items-center gap-1 rounded-full border border-forest/40 px-2.5 py-1 text-xs font-semibold text-forest active:bg-forest-soft">
                    <RotateCcw size={12} />
                    {x.off ? '넣기' : '되돌리기'}
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => toggle(i)} data-testid="trim-del" className="flex items-center gap-1 rounded-full border border-red-300 px-2.5 py-1 text-xs font-semibold text-red-700 active:bg-red-50">
                      <Trash2 size={12} />
                      삭제
                    </button>
                    {i > 0 && (
                      <button type="button" onClick={() => mark(range(0, i))} data-testid="trim-above" className="rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-600 active:bg-neutral-100">
                        위 모두 삭제
                      </button>
                    )}
                    {i < initial.length - 1 && (
                      <button type="button" onClick={() => mark(range(i + 1, initial.length))} data-testid="trim-below" className="rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-600 active:bg-neutral-100">
                        아래 모두 삭제
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
