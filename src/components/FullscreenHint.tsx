import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { isNative } from '../lib/nativeBridge'

const KEY = 'er-fs-hint-off'

/** 홈 화면의 아이콘으로 연 앱(주소창 · 탭 막대가 없는 전체 화면)인지 */
export function isStandalone(): boolean {
  try {
    return (navigator as unknown as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches
  } catch {
    return false
  }
}

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** 아이폰 · 아이패드 사파리에서 가로로 돌렸을 때: 사파리의 주소창 · 탭 막대는 웹앱이 숨길 수 없어서, 전체 화면으로 쓰는 방법을 한 번 알려 준다. */
export default function FullscreenHint() {
  const [land, setLand] = useState(() => window.innerWidth > window.innerHeight)
  const [off, setOff] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    const on = () => setLand(window.innerWidth > window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  if (!land || off || closed || isNative() || isStandalone() || !isApple()) return null
  return (
    <div
      className="fixed bottom-3 left-1/2 z-[90] w-[min(32rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl bg-ink px-4 py-3 text-white shadow-2xl"
      role="status"
      data-testid="fs-hint"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-[13px] leading-snug">
          <b>화면 위의 주소창 · 탭 막대는 사파리가 보여 주는 것이라 앱이 숨길 수 없어요.</b>
          <br />
          꽉 찬 화면으로 쓰려면 공유 버튼 → <b>「홈 화면에 추가」</b> 한 뒤, <b>홈 화면의 아이콘</b>으로 열어 주세요.
        </p>
        <button type="button" onClick={() => setClosed(true)} aria-label="닫기" data-testid="fs-hint-close" className="flex-none rounded-lg p-1 text-white/80 active:bg-white/10">
          <X size={18} />
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(KEY, '1')
          } catch {
            /* 저장 못 해도 이번엔 닫는다 */
          }
          setOff(true)
        }}
        data-testid="fs-hint-off"
        className="mt-1.5 text-[12px] font-semibold text-white/70 underline"
      >
        다시 보지 않기
      </button>
    </div>
  )
}
