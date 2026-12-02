import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import type { NoteColor } from '../lib/types'
import { COLOR_CLS, COLOR_KO } from '../lib/noteColors'

const COLORS = ['yellow', 'green', 'pink', 'blue'] as const

/** 본문에서 고른(또는 이미 칠한) 글 옆에 뜨는 색 · 메모 팝업 */
export default function NoteSheet({
  text,
  color: color0,
  note: note0,
  isNew,
  rect,
  onSave,
  onDelete,
  onClearPart,
  onClose,
}: {
  text: string
  color: NoteColor
  note: string
  isNew: boolean
  /** 글이 있는 자리(화면 좌표). 팝업이 이 글을 가리지 않게 위나 아래에 뜬다 */
  rect: { top: number; bottom: number; left: number; right: number }
  onSave: (color: NoteColor, note: string) => void
  onDelete?: () => void
  /** 형광펜만 / 메모만 지우기 */
  onClearPart?: (part: 'color' | 'note') => void
  onClose: () => void
}) {
  const [color, setColor] = useState<NoteColor>(color0)
  const [note, setNote] = useState(note0)
  // 메모가 있는 글을 눌렀을 때는 먼저 포스트잇처럼 읽기만 보여 주고, 「수정」을 누르면 고치는 화면으로 바뀐다
  const hasMemo = !isNew && note0.trim() !== ''
  const [view, setView] = useState(hasMemo)
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = view ? Math.min(vw - 16, 320) : Math.min(vw - 16, Math.max(360, Math.min(520, vw * 0.5)))
  const left = Math.max(8, Math.min((rect.left + rect.right) / 2 - w / 2, vw - w - 8))
  const below = vh - rect.bottom - 12
  const above = rect.top - 12
  const place = below >= (view ? 170 : 270) || below >= above ? 'below' : 'above'
  const pos =
    place === 'below'
      ? { top: rect.bottom + 8, maxHeight: Math.max(200, below) }
      : { bottom: vh - rect.top + 8, maxHeight: Math.max(200, above) }

  if (view) {
    const tint = color0 === 'yellow' ? 'bg-yellow-100' : color0 === 'green' ? 'bg-green-100' : color0 === 'pink' ? 'bg-pink-100' : color0 === 'blue' ? 'bg-blue-100' : 'bg-yellow-50'
    return (
      <div className="fixed inset-0 z-[66]" onClick={onClose}>
        <div
          role="dialog"
          aria-label="메모"
          className={`absolute overflow-y-auto rounded-xl border border-black/10 p-3.5 shadow-xl ${tint}`}
          style={{ left, width: w, ...pos }}
          onClick={(e) => e.stopPropagation()}
          data-testid="note-view"
        >
          <p className="line-clamp-2 border-l-4 border-forest/40 pl-2.5 font-serif text-[13px] leading-snug text-neutral-500" data-testid="note-view-text">
            {text}
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-[16px] leading-relaxed text-ink" data-testid="note-view-memo">
            {note0}
          </p>
          <div className="mt-3 flex items-center gap-1 border-t border-black/10 pt-2">
            <button type="button" onClick={() => setView(false)} data-testid="note-edit" className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-bold text-forest active:bg-black/5">
              <Pencil size={15} />
              수정
            </button>
            {onDelete && (
              <button type="button" onClick={onDelete} data-testid="note-delete" className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-bold text-red-700 active:bg-red-50">
                <Trash2 size={15} />
                삭제
              </button>
            )}
            <button type="button" onClick={onClose} data-testid="note-close" className="ml-auto rounded-lg px-2.5 py-2 text-sm font-semibold text-neutral-500 active:bg-black/5">
              닫기
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[66]" onClick={onClose}>
      <div
        role="dialog"
        aria-label="형광펜 · 메모"
        className="absolute overflow-y-auto rounded-2xl border border-neutral-200 bg-paper p-4 shadow-2xl"
        style={{ left, width: w, ...pos }}
        onClick={(e) => e.stopPropagation()}
        data-testid="note-sheet"
      >
        <p className="line-clamp-2 border-l-4 border-forest/40 pl-3 font-serif text-[15px] leading-snug text-neutral-700" data-testid="note-sheet-text">
          {text}
        </p>
        <div className="mt-3 flex items-center gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`${COLOR_KO[c]} 형광펜`}
              aria-pressed={color === c}
              data-testid={`sheet-${c}`}
              className={`h-8 w-8 rounded-full ${COLOR_CLS[c]} ${color === c ? 'ring-2 ring-forest ring-offset-2' : ''}`}
            />
          ))}
          <button
            type="button"
            onClick={() => setColor('none')}
            aria-pressed={color === 'none'}
            data-testid="sheet-none"
            className={`ml-1 rounded-full border px-3 py-1 text-xs font-semibold ${color === 'none' ? 'border-forest bg-forest text-white' : 'border-neutral-300 text-neutral-600'}`}
          >
            색 없음
          </button>
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          autoFocus={!isNew || color0 === 'none' || hasMemo}
          placeholder="이 글에 대한 메모를 남겨요 (없어도 돼요)"
          data-testid="sheet-input"
          className="mt-3 w-full rounded-xl border border-neutral-300 px-3 py-2 text-[16px] leading-snug"
        />
          {onDelete && (
            <div className="mt-3 flex flex-wrap items-center gap-x-1 border-t border-neutral-100 pt-2" data-testid="sheet-delete-row">
              {color0 !== 'none' && note0 && onClearPart && (
                <button type="button" onClick={() => onClearPart('color')} data-testid="sheet-clear-color" className="rounded-lg px-1.5 py-2 text-xs font-semibold text-red-700 active:bg-red-50">
                  형광펜만 지우기
                </button>
              )}
              {note0 && color0 !== 'none' && onClearPart && (
                <button type="button" onClick={() => onClearPart('note')} data-testid="sheet-clear-note" className="rounded-lg px-1.5 py-2 text-xs font-semibold text-red-700 active:bg-red-50">
                  메모만 지우기
                </button>
              )}
              <button type="button" onClick={onDelete} data-testid="sheet-delete" className="flex items-center gap-1 rounded-lg px-1.5 py-2 text-xs font-semibold text-red-700 active:bg-red-50">
                <Trash2 size={14} />
                모두 지우기
              </button>
            </div>
          )}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (hasMemo) {
                setColor(color0)
                setNote(note0)
                setView(true)
              } else onClose()
            }}
            data-testid="sheet-cancel"
            className="ml-auto rounded-xl px-4 py-2.5 text-sm font-semibold text-neutral-500"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => onSave(color, note.trim())}
            data-testid="sheet-save"
            className="rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-white"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  )
}
