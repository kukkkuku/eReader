import { useEffect, useState } from 'react'
import { setConfirmListener, type ConfirmRequest } from '../lib/confirm'
import { lockScroll } from '../lib/scrollLock'

/** askConfirm()이 부르는 확인 창을 그리는 곳(앱 맨 위에 하나만 둔다) */
export default function ConfirmHost() {
  const [req, setReq] = useState<ConfirmRequest | null>(null)

  useEffect(() => {
    setConfirmListener((r) => setReq(r))
    return () => setConfirmListener(null)
  }, [])

  // 확인 창이 떠 있는 동안 뒤 화면이 스크롤되지 않게 잠근다
  const open = !!req
  useEffect(() => (open ? lockScroll() : undefined), [open])

  if (!req) return null
  const done = (ok: boolean) => {
    req.resolve(ok)
    setReq(null)
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-3" onClick={() => done(false)}>
      <div role="alertdialog" aria-modal className="w-full confirm-w rounded-3xl bg-paper p-5 shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="confirm-dialog">
        <p className="whitespace-pre-line text-[16px] font-semibold leading-relaxed">{req.message}</p>
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={() => done(false)} data-testid="confirm-cancel" className="flex-1 rounded-2xl border border-neutral-200 py-3 font-semibold">
            취소
          </button>
          <button type="button" onClick={() => done(true)} data-testid="confirm-ok" className="flex-1 rounded-2xl bg-red-600 py-3 font-semibold text-white active:bg-red-700">
            {req.okLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
