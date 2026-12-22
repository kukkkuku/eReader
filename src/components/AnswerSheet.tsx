import { Sparkles, X } from 'lucide-react'
import type { AiAnswer } from '../lib/types'
import AnswerCard from './AnswerCard'

/** 문장 옆 AI 표시를 누르면 뜨는 답 팝업(그 문장에 물어 둔 답이 여러 개면 모두) */
export default function AnswerSheet({ answers, onClose }: { answers: AiAnswer[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[66]" data-testid="answer-sheet">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div
        role="dialog"
        aria-label="AI 답"
        className="absolute inset-x-0 bottom-0 mx-auto max-h-[80vh] max-w-xl overflow-y-auto rounded-t-3xl border-t border-neutral-200 bg-paper px-4 pt-4 shadow-2xl"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 16px)' }}
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[17px] font-bold">
            <Sparkles size={18} className="text-forest" /> AI 답
          </p>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-lg p-1.5 text-neutral-500 active:bg-neutral-200" data-testid="answer-sheet-close">
            <X size={22} />
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          {answers.map((a) => (
            <AnswerCard key={a.id} a={a} />
          ))}
        </div>
      </div>
    </div>
  )
}
