import { useRef } from 'react'
import { Play } from 'lucide-react'

const MIN_H = 90

/** 읽기 화면 위쪽(가로로 넓은 화면은 왼쪽)에 띄우는 영상. 손잡이를 끌어 크기를 조절하고, 접으면 얇은 줄만 남는다. */
export default function VideoPanel({
  url,
  wide,
  folded,
  height,
  onHeight,
  onFold,
  onSettings,
}: {
  url: string
  wide: boolean
  folded: boolean
  height: number
  /** 끄는 동안(commit=false)과 놓았을 때(commit=true) */
  onHeight: (h: number, commit: boolean) => void
  onFold: (f: boolean) => void
  onSettings: () => void
}) {
  const drag = useRef<{ y: number; h: number } | null>(null)
  const pill = 'rounded-full bg-black/55 px-2.5 py-1 text-[11.5px] font-bold text-white active:bg-black/75'

  if (wide) {
    // 가로로 넓은 화면: 왼쪽에 영상(16:9), 오른쪽이 글
    return (
      <div className="relative flex w-[46%] flex-none items-center justify-center bg-black" data-testid="video-panel" data-mode="side">
        <iframe
          src={url}
          title="영상"
          className="aspect-video w-full border-0"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          data-testid="video-frame"
        />
        <div className="absolute right-2 top-2 flex gap-1.5">
          <button type="button" onClick={onSettings} data-testid="video-settings" className={pill}>
            설정
          </button>
        </div>
      </div>
    )
  }

  if (folded) {
    return (
      <div className="flex h-11 flex-none items-center gap-2.5 bg-[#2b2f36] px-3 text-white" data-testid="video-panel" data-mode="folded">
        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[#2b2f36]">
          <Play size={13} fill="currentColor" className="ml-px" />
        </span>
        <span className="text-[13px] font-bold">영상 보기</span>
        <button type="button" onClick={() => onFold(false)} data-testid="video-unfold" className="ml-auto rounded-full border border-white/50 px-3 py-1 text-xs font-bold active:bg-white/20">
          펼치기
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="relative flex-none bg-black" style={{ height }} data-testid="video-panel" data-mode="top">
        <iframe
          src={url}
          title="영상"
          className="h-full w-full border-0"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          data-testid="video-frame"
        />
        <div className="absolute right-2 top-2 flex gap-1.5">
          <button type="button" onClick={() => onFold(true)} data-testid="video-fold" className={pill}>
            접기
          </button>
          <button type="button" onClick={onSettings} data-testid="video-settings" className={pill}>
            설정
          </button>
        </div>
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="영상 크기 조절"
        data-testid="video-grip"
        className="flex h-6 flex-none cursor-row-resize items-center justify-center border-b border-neutral-200 bg-[color:var(--rd-bg)]"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, h: height }
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          onHeight(Math.max(MIN_H, Math.min(Math.round(window.innerHeight * 0.6), d.h + e.clientY - d.y)), false)
        }}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          if (d) onHeight(Math.max(MIN_H, Math.min(Math.round(window.innerHeight * 0.6), d.h + e.clientY - d.y)), true)
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <i className="block h-[5px] w-11 rounded-full bg-neutral-300" />
      </div>
    </>
  )
}
