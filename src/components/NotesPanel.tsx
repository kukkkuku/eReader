import { Highlighter, NotebookPen, Trash2, X } from 'lucide-react'
import type { Note } from '../lib/types'
import { COLOR_CLS } from './AnnotateBar'

/** 이 책의 형광펜 · 메모 모아 보기. 누르면 그 자리로 간다. */
export default function NotesPanel({ notes, onGo, onRemove, onClose }: { notes: Note[]; onGo: (n: Note) => void; onRemove: (n: Note) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label="형광펜 · 메모"
        className="flex max-h-[85%] w-full max-w-sm flex-col rounded-t-3xl bg-paper p-5 shadow-xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(16px + var(--safe-bottom))' }}
        onClick={(e) => e.stopPropagation()}
        data-testid="notes-panel"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Highlighter size={20} className="text-forest" />
            형광펜 · 메모 <span className="text-sm font-semibold text-neutral-400">{notes.length}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="-mr-1 rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100">
            <X size={22} />
          </button>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {notes.length === 0 ? (
            <p className="py-8 text-center text-sm leading-relaxed text-neutral-500" data-testid="notes-empty">
              아직 없어요. 위쪽 형광펜 버튼을 누르고 글자를 끌어서 고르거나,
              <br />
              단어를 눌러 나오는 카드에서 칠하고 메모할 수 있어요.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100" data-testid="notes-list">
              {notes.map((n) => (
                <li key={n.id} className="flex items-start gap-2 py-3" data-testid="note-row">
                  <button type="button" onClick={() => onGo(n)} className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
                    <span className={`mt-1 h-3.5 w-3.5 flex-none rounded-full ${n.color === 'none' ? 'border border-neutral-300' : COLOR_CLS[n.color]}`} />
                    <span className="min-w-0">
                      <span className="line-clamp-3 font-serif text-[15px] leading-snug text-neutral-700">{n.text}</span>
                      {n.note && (
                        <span className="mt-1 flex items-start gap-1 text-[14px] leading-snug text-ink">
                          <NotebookPen size={14} className="mt-0.5 flex-none text-forest" />
                          <span className="whitespace-pre-wrap">{n.note}</span>
                        </span>
                      )}
                    </span>
                  </button>
                  <button type="button" onClick={() => onRemove(n)} aria-label="지우기" data-testid="note-del" className="flex-none rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100">
                    <Trash2 size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
