import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

/** 설정 화면 조각(아이폰 설정 · I-grab과 같은 모양): 둥근 묶음 · 한 줄 · 켜기 스위치 · 진행 막대 */
export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="mb-3 overflow-hidden rounded-2xl border border-black/5 set-group bg-white/70 [&>*+*]:border-t [&>*+*]:border-black/5">{children}</div>
}

export function SettingsRow({ icon, label, value, right, onClick, testId }: { icon?: ReactNode; label: string; value?: ReactNode; right?: ReactNode; onClick?: () => void; testId?: string }) {
  const inner = (
    <>
      {icon && <span className="flex-none text-forest">{icon}</span>}
      <span className="min-w-0 flex-1 truncate text-[15px]">{label}</span>
      {value !== undefined && <span className="min-w-0 max-w-[55%] truncate text-right text-sm text-neutral-500">{value}</span>}
      {right}
      {onClick && <ChevronRight size={18} className="flex-none text-neutral-400" />}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} data-testid={testId} className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left active:bg-black/5">
      {inner}
    </button>
  ) : (
    <div data-testid={testId} className="flex items-center gap-2.5 px-3.5 py-3">
      {inner}
    </div>
  )
}

export function Toggle({ on, onChange, testId, label }: { on: boolean; onChange: (v: boolean) => void; testId?: string; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} data-testid={testId} className={`relative h-[26px] w-11 flex-none rounded-full transition-colors ${on ? 'bg-forest' : 'bg-neutral-300'}`}>
      <span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'right-[3px]' : 'left-[3px]'}`} />
    </button>
  )
}

/** 동기화 진행: 「… 12 / 31」이 들어 있으면 글 + 숫자 + 막대, 아니면 글만 */
export function StepProgress({ step }: { step: string }) {
  const m = /(\d+)\s*\/\s*(\d+)\s*$/.exec(step)
  const text = m ? step.slice(0, m.index).replace(/[…\s]+$/, '') : step
  const done = m ? Number(m[1]) : 0
  const total = m ? Number(m[2]) : 0
  return (
    <span className="block" data-testid="sync-step" role="status">
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate">{text}</span>
        {m && <span className="flex-none text-sm font-normal tabular-nums text-neutral-500">{done} / {total}</span>}
      </span>
      {m && total > 0 && (
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-neutral-200">
          <span className="block h-full rounded-full bg-forest transition-all" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
        </span>
      )}
    </span>
  )
}
