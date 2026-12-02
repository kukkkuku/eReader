import { useState } from 'react'
import { RotateCcw, Trash2 } from 'lucide-react'
import Dialog from './Dialog'

/** 가져온 글을 문단 목록으로 보여 주고, 필요 없는 문단(메뉴 · 플레이어 문구 · 다음 글 목록 등)을 눌러서 뺀다. 사이트마다 군더더기가 달라 자동으로 다 못 거르므로 직접 정리할 수 있게 한다. */
export default function ParagraphTrim({ text, onDone, onClose }: { text: string; onDone: (text: string) => void; onClose: () => void }) {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const [gone, setGone] = useState<Set<number>>(new Set())
  const kept = paras.filter((_, i) => !gone.has(i))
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

  return (
    <Dialog
      title="문단 정리"
      subtitle="필요 없는 문단은 「삭제」로 빼세요. 메뉴가 끝에 길게 붙어 있으면 「아래 모두 삭제」가 빨라요"
      onClose={onClose}
      z={80}
      fit
      testId="para-trim"
      closeTestId="trim-close"
      footer={
        <button type="button" onClick={() => onDone(kept.join('\n\n'))} disabled={kept.length === 0} data-testid="trim-done" className="w-full rounded-2xl bg-forest py-3 font-semibold text-white disabled:opacity-50">
          {gone.size > 0 ? `${gone.size}개 빼고 완료 (${kept.length}문단)` : `완료 (${kept.length}문단)`}
        </button>
      }
    >
      <ul className="divide-y divide-neutral-100" data-testid="trim-list">
        {paras.map((p, i) => {
          const off = gone.has(i)
          return (
            <li key={i} className={`py-2.5 ${off ? 'opacity-45' : ''}`} data-testid="trim-row" data-gone={off}>
              <p className={`text-[14px] leading-snug ${off ? 'line-through' : ''}`}>
                <span className="mr-1.5 text-xs font-bold text-neutral-400">{i + 1}</span>
                {p.length > 220 ? `${p.slice(0, 220)}…` : p}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {off ? (
                  <button type="button" onClick={() => toggle(i)} data-testid="trim-undo" className="flex items-center gap-1 rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-600 active:bg-neutral-100">
                    <RotateCcw size={12} />
                    되돌리기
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
                    {i < paras.length - 1 && (
                      <button type="button" onClick={() => mark(range(i + 1, paras.length))} data-testid="trim-below" className="rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-600 active:bg-neutral-100">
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
