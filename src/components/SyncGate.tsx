import { useEffect } from 'react'
import { Check, CloudOff, RefreshCw } from 'lucide-react'
import { StepProgress } from './SettingsUi'

/** 앱을 열 때 뜨는 동기화 확인 창의 상태 */
export type Gate =
  | { phase: 'run'; step: string }
  | { phase: 'done'; text: string; warn?: string }
  | { phase: 'fail'; text: string; /** 로그인이 풀려서 못 했으면 로그인 단추를 보여 준다 */ login?: boolean }

/** 앱을 열자마자 다른 기기와 맞추는 동안 띄우는 창. 끝나면 무엇을 받았는지 보여 주고 스스로 닫힌다 */
export default function SyncGate({ gate, onClose, onRetry, onLogin }: { gate: Gate; onClose: () => void; onRetry: () => void; onLogin: () => void }) {
  // 문제없이 끝났으면 잠깐 보여 주고 닫는다(알릴 것이 있으면 닫기를 누를 때까지 둔다)
  useEffect(() => {
    if (gate.phase !== 'done' || gate.warn) return
    const t = window.setTimeout(onClose, 1800)
    return () => window.clearTimeout(t)
  }, [gate, onClose])

  const sub = 'flex-1 rounded-2xl border-[1.5px] border-neutral-300 bg-white py-2.5 text-[14px] font-bold text-neutral-600 active:bg-neutral-100'
  const main = 'flex-1 rounded-2xl bg-forest py-2.5 text-[14px] font-bold text-white active:bg-forest-dark'
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-3" data-testid="sync-gate">
      <div role="dialog" aria-modal aria-label="동기화 확인" className="w-full max-w-[20rem] rounded-3xl bg-paper p-5 shadow-xl">
        {gate.phase === 'run' && (
          <>
            <p className="flex items-center gap-2 text-[16px] font-bold text-ink">
              <RefreshCw size={18} className="animate-spin text-forest" /> 다른 기기와 맞추는 중
            </p>
            <div className="mt-3 text-[14px] font-semibold text-forest">
              <StepProgress step={gate.step || '확인하는 중…'} />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-neutral-500">끝나면 바로 닫혀요. 기다리지 않고 써도 뒤에서 계속 맞춰요.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={onClose} className={sub} data-testid="sync-gate-skip">
                기다리지 않고 쓰기
              </button>
            </div>
          </>
        )}
        {gate.phase === 'done' && (
          <>
            <p className="flex items-center gap-2 text-[16px] font-bold text-ink">
              <Check size={18} className="text-forest" /> 동기화했어요
            </p>
            <p className="mt-2 text-[14px] leading-relaxed text-neutral-700" data-testid="sync-gate-text">
              {gate.text}
            </p>
            {gate.warn && <p className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-xs leading-relaxed text-orange-700">{gate.warn}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={onClose} className={main} data-testid="sync-gate-close">
                확인
              </button>
            </div>
          </>
        )}
        {gate.phase === 'fail' && (
          <>
            <p className="flex items-center gap-2 text-[16px] font-bold text-ink">
              <CloudOff size={18} className="text-red-600" /> 동기화하지 못했어요
            </p>
            <p className="mt-2 text-[14px] leading-relaxed text-neutral-700" data-testid="sync-gate-text">
              {gate.text}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">이 기기에 있는 책 · 단어는 그대로예요.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={onClose} className={sub} data-testid="sync-gate-close">
                닫기
              </button>
              <button type="button" onClick={gate.login ? onLogin : onRetry} className={main} data-testid="sync-gate-retry">
                {gate.login ? '구글로 로그인' : '다시 시도'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
