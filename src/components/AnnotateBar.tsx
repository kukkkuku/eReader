import { useState } from 'react'
import { Highlighter, NotebookPen } from 'lucide-react'
import type { Note, NoteColor } from '../lib/types'

export const COLOR_CLS: Record<Exclude<NoteColor, 'none'>, string> = {
  yellow: 'bg-yellow-300',
  green: 'bg-green-300',
  pink: 'bg-pink-300',
  blue: 'bg-blue-300',
}
export const COLOR_KO: Record<Exclude<NoteColor, 'none'>, string> = { yellow: '노랑', green: '초록', pink: '분홍', blue: '파랑' }
const COLORS = ['yellow', 'green', 'pink', 'blue'] as const

export interface AnnotateProps {
  /** 누른 자리에 이미 있는 형광펜 · 메모 */
  existing: Note | null
  onColor: (color: Exclude<NoteColor, 'none'>, scope: 'sentence' | 'word') => void
  onMemo: (text: string) => void
  onRemove: () => void
}

/** 단어 카드 안의 형광펜 · 메모 줄 */
export default function AnnotateBar({ existing, onColor, onMemo, onRemove }: AnnotateProps) {
  const [scope, setScope] = useState<'sentence' | 'word'>('sentence')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(existing?.note ?? '')

  return (
    <div className="mt-2.5 rounded-xl bg-paper px-3 py-2" data-testid="annotate">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="flex items-center gap-1 text-xs font-bold text-forest">
          <Highlighter size={14} />
          형광펜
        </span>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onColor(c, scope)}
            aria-label={`${COLOR_KO[c]} 형광펜${existing?.color === c ? ' 지우기' : ''}`}
            aria-pressed={existing?.color === c}
            data-testid={`hl-${c}`}
            className={`h-7 w-7 rounded-full ${COLOR_CLS[c]} ${existing?.color === c ? 'ring-2 ring-forest ring-offset-2' : ''}`}
          />
        ))}
        {!existing && (
          <span className="ml-1 inline-flex overflow-hidden rounded-full border border-neutral-300 text-xs font-semibold" role="radiogroup" aria-label="칠할 범위">
            {(['sentence', 'word'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                onClick={() => setScope(s)}
                data-testid={`scope-${s}`}
                className={`px-2.5 py-1 ${scope === s ? 'bg-forest text-white' : 'text-neutral-600'}`}
              >
                {s === 'sentence' ? '문장' : '단어'}
              </button>
            ))}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setText(existing?.note ?? '')
            setEditing((e) => !e)
          }}
          data-testid="memo-open"
          className="ml-auto flex items-center gap-1 rounded-full border border-forest/30 px-3 py-1 text-xs font-semibold text-forest active:bg-forest-soft"
        >
          <NotebookPen size={14} />
          {existing?.note ? '메모 수정' : '메모'}
        </button>
      </div>
      {existing?.note && !editing && (
        <p className="mt-2 whitespace-pre-wrap rounded-lg bg-forest-soft px-2.5 py-2 text-[14px] leading-snug text-ink" data-testid="memo-text">
          {existing.note}
        </p>
      )}
      {editing && (
        <div className="mt-2" data-testid="memo-editor">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            autoFocus
            placeholder="이 문장에 대한 메모를 남겨요"
            data-testid="memo-input"
            className="w-full rounded-lg border border-neutral-300 px-2.5 py-2 text-[16px] leading-snug"
          />
          <div className="mt-1.5 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-neutral-500">
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                onMemo(text.trim())
                setEditing(false)
              }}
              data-testid="memo-save"
              className="rounded-lg bg-forest px-4 py-1.5 text-sm font-semibold text-white"
            >
              저장
            </button>
          </div>
        </div>
      )}
      {existing && (
        <button type="button" onClick={onRemove} data-testid="note-remove" className="mt-1.5 text-xs font-semibold text-red-700 underline">
          형광펜 · 메모 모두 지우기
        </button>
      )}
    </div>
  )
}
