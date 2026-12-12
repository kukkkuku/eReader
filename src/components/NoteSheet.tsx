import { useState } from 'react'
import { Pencil, Trash2, X } from 'lucide-react'
import type { NoteColor, PostitColor } from '../lib/types'
import { COLOR_CLS, COLOR_KO, POSTIT, POSTIT_COLORS } from '../lib/noteColors'

/** 포스트잇 종이 색: 지금 색의 칩 하나만 두고, 누르면 6가지 색이 떠서 고른다 */
function PostitChip({ value, onPick, prefix }: { value: PostitColor; onPick: (c: PostitColor) => void; prefix: string }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`포스트잇 색 바꾸기(지금 ${POSTIT[value].ko})`}
        aria-expanded={open}
        data-testid={`${prefix}-chip`}
        className={`h-9 w-9 flex-none rounded-lg border-2 border-black/25 shadow-sm ${POSTIT[value].paper}`}
      />
      {open && (
        <span className="absolute left-full top-1/2 z-20 ml-1.5 flex -translate-y-1/2 items-center gap-1.5 rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-black/10" data-testid={`${prefix}-picker`}>
          {POSTIT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                onPick(c)
                setOpen(false)
              }}
              aria-label={`${POSTIT[c].ko} 포스트잇`}
              aria-pressed={value === c}
              data-testid={`${prefix}-${c}`}
              className={`h-8 w-8 flex-none rounded-md border border-black/15 ${POSTIT[c].paper} ${value === c ? 'ring-2 ring-forest ring-offset-1' : ''}`}
            />
          ))}
        </span>
      )}
    </span>
  )
}

const COLORS = ['yellow', 'green', 'pink', 'blue'] as const

/** 본문에서 고른(또는 이미 칠한) 글 옆에 뜨는 색 · 메모 팝업 */
export default function NoteSheet({
  text,
  color: color0,
  note: note0,
  postit: postit0,
  isNew,
  rect,
  onSave,
  onPostit,
  onDelete,
  onClearPart,
  onClose,
}: {
  text: string
  color: NoteColor
  note: string
  /** 메모(포스트잇) 종이 색 */
  postit: PostitColor
  isNew: boolean
  /** 글이 있는 자리(화면 좌표). 팝업이 이 글을 가리지 않게 위나 아래에 뜬다 */
  rect: { top: number; bottom: number; left: number; right: number }
  onSave: (color: NoteColor, note: string, postit: PostitColor) => void
  /** 읽기 포스트잇에서 종이 색만 바로 바꿀 때(창은 그대로 둔다) */
  onPostit?: (postit: PostitColor) => void
  onDelete?: () => void
  /** 형광펜만 / 메모만 지우기 */
  onClearPart?: (part: 'color' | 'note') => void
  onClose: () => void
}) {
  const [color, setColor] = useState<NoteColor>(color0)
  const [note, setNote] = useState(note0)
  const [postit, setPostit] = useState<PostitColor>(postit0)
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
    // 위 한 줄: 색 칩 · 수정 · 삭제 · 닫기(모두 아이콘만). 아래: 메모 내용을 크게
    const icon = 'flex h-9 w-9 flex-none items-center justify-center rounded-lg active:bg-black/10'
    return (
      <div className="fixed inset-0 z-[66]" onClick={onClose}>
        <div
          role="dialog"
          aria-label="메모"
          className={`absolute min-h-[150px] overflow-y-auto rounded-sm p-3 shadow-[0_10px_18px_-6px_rgba(0,0,0,0.5)] ${POSTIT[postit].paper}`}
          style={{ left, width: w, ...pos }}
          onClick={(e) => e.stopPropagation()}
          data-testid="note-view"
        >
          <div className="flex items-center gap-1" data-testid="note-view-bar">
            <PostitChip
              value={postit}
              onPick={(c) => {
                setPostit(c)
                onPostit?.(c)
              }}
              prefix="postit"
            />
            <button type="button" onClick={() => setView(false)} aria-label="수정" title="수정" data-testid="note-edit" className={`${icon} text-forest`}>
              <Pencil size={19} />
            </button>
            {onDelete && (
              <button type="button" onClick={onDelete} aria-label="삭제" title="삭제" data-testid="note-delete" className={`${icon} text-red-700`}>
                <Trash2 size={19} />
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="닫기" title="닫기" data-testid="note-close" className={`${icon} ml-auto text-black/60`}>
              <X size={21} />
            </button>
          </div>
          <p className="mt-3 whitespace-pre-wrap break-words text-[18px] font-medium leading-relaxed text-ink" data-testid="note-view-memo">
            {note0}
          </p>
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
            className={`ml-1 rounded-full border px-3 py-1 text-xs font-semibold ${color === 'none' ? 'border-transparent bg-forest-soft font-extrabold text-forest' : 'border-neutral-300 text-neutral-600'}`}
          >
            색 없음
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="flex-none text-xs font-semibold text-neutral-500">메모지</span>
          <PostitChip value={postit} onPick={setPostit} prefix="sheet-postit" />
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          autoFocus={!isNew || color0 === 'none' || hasMemo}
          placeholder="이 글에 대한 메모를 남겨요 (없어도 돼요)"
          data-testid="sheet-input"
          className={`mt-2 w-full rounded-sm border border-black/10 px-3 py-2 text-[16px] leading-snug shadow-inner ${POSTIT[postit].paper}`}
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
                setPostit(postit0)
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
            onClick={() => onSave(color, note.trim(), postit)}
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
