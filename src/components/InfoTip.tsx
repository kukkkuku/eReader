import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'

/** 작은 ⓘ 버튼. 누르면 설명이 말풍선으로 뜨고, 다시 누르거나 다른 곳을 누르면 닫힌다. warn이면 주의(주황) 색 */
export default function InfoTip({ children, up, wide, left, label = '설명 보기' }: { children: ReactNode; warn?: boolean; up?: boolean; wide?: boolean; left?: boolean; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <span ref={ref} className="relative inline-flex flex-none align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        data-testid="info-tip"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full p-1 text-neutral-400 active:bg-black/10"
      >
        <Info size={17} />
      </button>
      {open && (
        <span
          role="tooltip"
          data-testid="info-tip-body"
          className={`absolute ${left ? 'left-0' : 'right-0'} z-20 ${wide ? 'w-[17.5rem]' : 'w-60'} rounded-xl bg-ink px-3 py-2.5 text-left text-xs font-normal leading-relaxed text-white shadow-xl ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
        >
          {children}
        </span>
      )}
    </span>
  )
}
