import { useEffect } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { lockScroll } from '../lib/scrollLock'
import { ChevronLeft, X } from 'lucide-react'

/** 앱 전체 팝업의 공통 틀: 가운데 카드 · 제목(왼쪽) + 닫기 X(제목 오른쪽 끝) · 스크롤되는 본문 · (선택) 아래 고정 버튼 줄.
 *  새 팝업은 이 틀로 만들어 제목 크기 · 닫기 위치 · 여백이 늘 같게 한다. */
export default function Dialog({
  title,
  subtitle,
  onClose,
  closeDisabled,
  z = 50,
  fit,
  testId,
  closeTestId = 'dialog-close',
  footer,
  onSubmit,
  onBack,
  backLabel = '뒤로',
  children,
}: {
  title: string
  /** 제목 아래 작은 설명 한 줄 */
  subtitle?: ReactNode
  onClose: () => void
  /** 작업 중이라 닫을 수 없을 때 */
  closeDisabled?: boolean
  z?: number
  /** 화면 높이에 맞춰 높이를 정하고 안의 입력칸이 남는 높이를 채움 */
  fit?: boolean
  testId?: string
  closeTestId?: string
  /** 아래 고정 버튼 줄 */
  footer?: ReactNode
  /** 주면 form으로 그린다(엔터로 저장) */
  onSubmit?: () => void
  /** 주면 제목 위에 「‹ 뒤로」(설정의 항목 화면처럼 한 단계 안으로 들어간 화면) */
  onBack?: () => void
  backLabel?: string
  children: ReactNode
}) {
  const Box = onSubmit ? 'form' : 'div'
  // 팝업이 떠 있는 동안 뒤 화면이 스크롤되지 않게 잠근다
  useEffect(() => lockScroll(), [])
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-3" style={{ zIndex: z, paddingTop: 'calc(var(--safe-top) + 0.75rem)', paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }} onClick={closeDisabled ? undefined : onClose}>
      <Box
        role="dialog"
        aria-modal
        aria-label={title}
        className={`${fit ? 'dialog-fit' : 'dialog-h'} dialog-w flex w-full flex-col rounded-3xl bg-paper shadow-xl`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={
          onSubmit
            ? (e: FormEvent) => {
                e.preventDefault()
                onSubmit()
              }
            : undefined
        }
        data-testid={testId}
      >
        <div className="flex flex-none items-start justify-between gap-2 px-5 pb-1 pt-4">
          <div className="min-w-0">
            {onBack && (
              <button type="button" onClick={onBack} data-testid="dialog-back" className="-ml-1.5 mb-0.5 flex items-center text-sm font-semibold text-forest">
                <ChevronLeft size={18} />
                {backLabel}
              </button>
            )}
            <h2 className="text-xl font-bold leading-snug">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs leading-snug text-neutral-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label="닫기"
            data-testid={closeTestId}
            className="-mr-1.5 flex-none rounded-lg p-1.5 text-neutral-400 disabled:opacity-40"
          >
            <X size={22} />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-3 pt-1">{children}</div>
        {footer && <div className="flex-none border-t border-black/5 px-5 pb-3 pt-2.5">{footer}</div>}
      </Box>
    </div>
  )
}
