import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, X } from 'lucide-react'

export interface LinkItem {
  name: string
  /** 이름 아래 작은 표시들(등급 · 분야 · 종류) */
  chips?: string[]
  desc: string
  url: string
}

/** 앱 안에서 뜨는 추천 사이트 카드: 설명 + 주소 + 「링크 복사」 + 「사이트 열기」(새 창). 사이트로 바로 튀어 나가지 않는다. */
export default function LinkSheet({ item, onClose, hint }: { item: LinkItem; onClose: () => void; hint?: string }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')

  useEffect(() => {
    if (copied !== 'ok') return
    const t = window.setTimeout(() => setCopied('idle'), 2500)
    return () => window.clearTimeout(t)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.url)
      setCopied('ok')
      return
    } catch {
      /* 아래 대체 방법 */
    }
    try {
      const ta = document.createElement('textarea')
      ta.value = item.url
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
      document.body.appendChild(ta)
      ta.select()
      ta.setSelectionRange(0, item.url.length)
      const done = document.execCommand('copy')
      ta.remove()
      setCopied(done ? 'ok' : 'fail')
    } catch {
      setCopied('fail')
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={item.name}
        className="w-full max-w-sm rounded-t-3xl bg-paper p-5 shadow-xl sm:rounded-3xl"
        style={{ paddingBottom: 'calc(20px + var(--safe-bottom))' }}
        onClick={(e) => e.stopPropagation()}
        data-testid="link-sheet"
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-xl font-bold leading-snug">{item.name}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="-mr-1 flex-none rounded-lg p-1.5 text-neutral-400 active:bg-neutral-100">
            <X size={22} />
          </button>
        </div>
        {item.chips && item.chips.length > 0 && (
          <p className="mt-1.5 flex flex-wrap gap-1">
            {item.chips.map((c, i) => (
              <span key={c + i} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${i === 0 ? 'bg-forest-soft text-forest' : 'border border-neutral-300 font-semibold text-neutral-600'}`}>
                {c}
              </span>
            ))}
          </p>
        )}
        <p className="mt-3 text-[15px] leading-relaxed text-neutral-700">{item.desc}</p>
        <p className="mt-3 break-all rounded-xl bg-forest-soft px-3 py-2 text-[13px] leading-snug text-forest" data-testid="link-url">
          {item.url}
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void copy()}
            data-testid="link-copy"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border-2 border-forest/30 py-3 font-semibold text-forest active:bg-forest-soft"
          >
            {copied === 'ok' ? <Check size={18} /> : <Copy size={18} />}
            {copied === 'ok' ? '복사했어요' : '링크 복사'}
          </button>
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            data-testid="link-open"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-forest py-3 font-semibold text-white active:bg-forest-dark"
          >
            <ExternalLink size={18} />
            사이트 열기
          </a>
        </div>
        {copied === 'fail' && <p className="mt-2 text-sm text-red-700">복사하지 못했어요. 위의 주소를 길게 눌러 복사해 주세요.</p>}
        {hint && <p className="mt-3 text-xs leading-relaxed text-neutral-500">{hint}</p>}
      </div>
    </div>
  )
}
